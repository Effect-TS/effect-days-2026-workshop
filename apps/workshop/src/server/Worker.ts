/**
 * The stateless Cloudflare Worker. It serves the built frontend from `dist/`
 * as static assets and hosts the full HTTP API, its authentication gates and
 * the live SSE endpoints. All Workshop state lives in the one
 * `WorkshopObject` Durable Object, which the API reaches over RPC
 * (`WorkshopObjectClient.ts`).
 *
 * Telemetry: with `OTEL_EXPORTER_OTLP_ENDPOINT` bound (the local stack or
 * `.env` under `alchemy dev`; unbound, and so off, in production unless
 * configured; see `OtlpConfig.ts`), Alchemy exports each event's traces, logs
 * and metrics there. The Worker also relays the browser's OTLP posts to it
 * (`OTLP_PROXY_PREFIX`), so they never reach the Durable Object.
 */
import * as Cloudflare from "@alchemy.run/cloudflare"
import { OTLP_PROXY_STATUS_PATH } from "@workshop/domain"
import * as Alchemy from "alchemy"
import * as Http from "alchemy/Http"
import {
  Config,
  ConfigProvider,
  Context,
  Effect,
  Layer,
  Option,
  Scope
} from "effect"
import {
  HttpClient,
  HttpClientRequest,
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse
} from "effect/http"
import { ApiLayer } from "./Api.ts"
import { WORKSHOP_DOMAIN } from "./FacilitatorAccess.ts"
import * as FacilitatorIdentity from "./FacilitatorIdentity.ts"
import * as HttpTracing from "./HttpTracing.ts"
import * as OtlpConfig from "./OtlpConfig.ts"
import * as ParticipantIdentity from "./ParticipantIdentity.ts"
import * as WorkshopConfig from "./WorkshopConfig.ts"
import {
  WORKSHOP_LOCATION_HINT,
  WORKSHOP_OBJECT_NAME,
  WorkshopObject,
  WorkshopObjectLive
} from "./WorkshopObject.ts"
import * as WorkshopObjectClient from "./WorkshopObjectClient.ts"

export default class Worker extends Cloudflare.Worker<Worker>()(
  "Worker",
  Effect.gen(function*() {
    return {
      main: import.meta.url,
      domain: WORKSHOP_DOMAIN,
      env: {
        // True only under `alchemy dev`, where it turns on the stand-in Facilitator identity.
        ALCHEMY_DEV: Alchemy.ALCHEMY_DEV,
        // `OTEL_EXPORTER_OTLP_ENDPOINT` (and headers) only when configured or the local stack runs:
        // unbound means no telemetry export and no OTLP proxy.
        ...(yield* OtlpConfig.envBindings),
        OTEL_SERVICE_NAME: Config.String("OTEL_SERVICE_NAME").pipe(
          Config.withDefault("workshop")
        )
      },
      assets: {
        directory: "./dist",
        notFoundHandling: "single-page-application" as const,
        runWorkerFirst: ["/api/*"]
      }
    }
  }),
  Effect.gen(function*() {
    // Read in the Init phase, so Alchemy binds the secrets at deploy time.
    const config = yield* WorkshopConfig.config.pipe(Effect.orDie)
    const objects = yield* WorkshopObject
    const object = () =>
      objects.getByName(WORKSHOP_OBJECT_NAME, {
        locationHint: WORKSHOP_LOCATION_HINT
      })

    // Built lazily on the first request (not during deploy/plan) so `WorkerConfigProvider()`
    // reads the real runtime bindings (e.g. `CLOUDFLARE_ACCESS_TEAM_DOMAIN` bound by
    // `protectFacilitatorPaths` after `Worker` is declared).
    const getHandleApi = yield* Effect.cached(
      Effect.gen(function*() {
        const env = yield* Cloudflare.WorkerConfigProvider()
        const appLayer = ApiLayer.pipe(
          Layer.provide(ParticipantIdentity.ParticipantIdentityLayer),
          Layer.provide(WorkshopObjectClient.layer(object)),
          Layer.provide(
            FacilitatorIdentity.FacilitatorIdentityLayer.pipe(
              Layer.provide(ConfigProvider.layer(env))
            )
          ),
          Layer.provide(Layer.succeed(WorkshopConfig.WorkshopConfig, config)),
          Layer.provide(Http.Platform)
        )
        const workerScope = yield* Scope.make()

        return yield* HttpRouter.toHttpEffect(appLayer).pipe(
          Scope.provide(workerScope),
          // HttpApi handlers run with the context they were built in over the
          // request's. Built lazily on the first fetch, the fiber carries that
          // request's HttpServerRequest, EventLifetime, and per-event OTLP
          // logger/tracer/span; build in an empty context so nothing from the
          // first request is captured onto later requests.
          Effect.updateContext((_: Context.Context<never>) => Context.empty())
        )
      })
    )

    return {
      fetch: Effect.gen(function*() {
        const request = yield* HttpServerRequest.HttpServerRequest
        if (HttpTracing.isOtlpProxyRequest(request)) {
          return yield* relayOtlp(request)
        }

        return yield* yield* getHandleApi
      })
    }
  }).pipe(
    // The init Effect is the Worker's entry point: Alchemy reads the per-event telemetry layer from here.
    // @effect-diagnostics-next-line strictEffectProvide:off
    Effect.provide(
      Layer.mergeAll(
        Alchemy.Telemetry.layer(HttpTracing.EventLayer),
        WorkshopObjectLive
      )
    )
  )
) {}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/**
 * Relays a browser's OTLP post to the configured collector, and answers the
 * browser's status probe (`OTLP_PROXY_STATUS_PATH`), which gates its export.
 * Not traced (`HttpTracing.EventLayer`). With no collector configured, the
 * probe says so and posts are accepted and dropped.
 */
function relayOtlp(request: HttpServerRequest.HttpServerRequest) {
  return Effect.gen(function*() {
    if (request.url === OTLP_PROXY_STATUS_PATH && request.method === "GET") {
      const maybeTarget = yield* OtlpConfig.OtlpTarget.pipe(
        Effect.orElseSucceed(() => Option.none())
      )
      const accepting = Option.isSome(maybeTarget) &&
        (yield* collectorAccepts(maybeTarget.value))

      return HttpServerResponse.jsonUnsafe({ accepting }, {
        headers: { "cache-control": "no-store" }
      })
    }
    return yield* Alchemy.Telemetry.relay()
  }).pipe(
    Effect.provideServiceEffect(
      ConfigProvider.ConfigProvider,
      Cloudflare.WorkerConfigProvider()
    )
  )
}

/** Whether the collector takes an empty trace export within two seconds. */
function collectorAccepts(target: OtlpConfig.OtlpTarget) {
  return Effect.gen(function*() {
    const client = (yield* HttpClient.HttpClient).pipe(
      HttpClient.filterStatusOk
    )
    yield* client.execute(
      HttpClientRequest.post(
        `${target.endpoint.replace(/\/$/, "")}/v1/traces`,
        {
          headers: OtlpConfig.headersOf(target)
        }
      ).pipe(HttpClientRequest.bodyJsonUnsafe({ resourceSpans: [] }))
    )

    return true
  }).pipe(
    Effect.timeout("2 seconds"),
    Effect.orElseSucceed(() => false)
  )
}
