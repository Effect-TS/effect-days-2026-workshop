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
import { WorkshopDomain } from "./FacilitatorAccess.ts"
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
    // No custom domain under `alchemy dev`, where WORKSHOP_DOMAIN is unset.
    const domain = yield* Config.option(WorkshopDomain).pipe(Effect.orDie)
    return {
      main: import.meta.url,
      domain: Option.getOrNull(domain),
      env: {
        ALCHEMY_DEV: Alchemy.ALCHEMY_DEV,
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

    // Built lazily on the first request, not during deploy/plan, so
    // `WorkerConfigProvider()` reads the real runtime bindings (some are bound
    // after `Worker` is declared).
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
          Layer.provide(Http.Platform),
          // The dev routes read `ALCHEMY_DEV` from the bindings.
          Layer.provide(ConfigProvider.layer(env))
        )
        const workerScope = yield* Scope.make()

        return yield* HttpRouter.toHttpEffect(appLayer).pipe(
          Scope.provide(workerScope),
          // HttpApi handlers run with the context they were built in, not the
          // request's: build in an empty context so the first request's
          // request, event and telemetry aren't captured for later ones.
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
    // Alchemy reads the per-event telemetry layer from the init Effect.
    // @effect-diagnostics-next-line strictEffectProvide:off
    Effect.provide(
      Layer.mergeAll(
        Alchemy.Telemetry.layer(HttpTracing.EventLayer),
        WorkshopObjectLive
      )
    )
  )
) {}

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
    // Forwarding telemetry must not make more of it: each batch would
    // otherwise export its own `POST` trace.
    Effect.withTracerEnabled(false),
    Effect.provideServiceEffect(
      ConfigProvider.ConfigProvider,
      Cloudflare.WorkerConfigProvider()
    )
  )
}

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
