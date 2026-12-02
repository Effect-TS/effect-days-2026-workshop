/**
 * The stateless Cloudflare Worker. It serves the built frontend from `dist/`
 * as static assets and forwards `/api/*` to the Workshop Durable Object.
 *
 * Deployed, Cloudflare Access guards the Facilitator paths
 * (`FacilitatorAccess.ts`) and the Durable Object verifies the Access JWT.
 * `alchemy dev` runs this same Worker and Durable Object locally in workerd,
 * with local SQLite storage for the object, no Access, and the stand-in
 * Facilitator identity.
 *
 * Telemetry: with `OTEL_EXPORTER_OTLP_ENDPOINT` bound (the local stack or
 * `.env` under `alchemy dev`; unbound, and so off, in production unless
 * configured; see `OtlpConfig.ts`), Alchemy exports each event's traces, logs
 * and metrics there. The Worker also relays the browser's OTLP posts to it
 * (`OTLP_PROXY_PREFIX`), so they never wake the Durable Object.
 */
import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Alchemy from "alchemy"
import { EMBED_PAGE_PREFIX, OTLP_PROXY_STATUS_PATH } from "@workshop/domain"
import { Config, ConfigProvider, Effect, Option } from "effect"
import { Headers, HttpClient, HttpClientRequest, HttpServerRequest, HttpServerResponse } from "effect/http"
import { WORKSHOP_DOMAIN } from "./FacilitatorAccess.ts"
import * as HttpTracing from "./HttpTracing.ts"
import * as OtlpConfig from "./OtlpConfig.ts"
import * as Telemetry from "./Telemetry.ts"
import WorkshopObject, { WORKSHOP_LOCATION_HINT, WORKSHOP_OBJECT_NAME } from "./WorkshopObject.ts"

export default class Worker extends Cloudflare.Worker<Worker>()(
  "Worker",
  Effect.gen(function* () {
    return {
      main: import.meta.url,
      domain: WORKSHOP_DOMAIN,
      env: {
        // True only under `alchemy dev`, where it turns on the stand-in Facilitator identity.
        ALCHEMY_DEV: Alchemy.ALCHEMY_DEV,
        // `OTEL_EXPORTER_OTLP_ENDPOINT` (and headers) only when configured or the local stack runs:
        // unbound means no telemetry export and no OTLP proxy.
        ...(yield* OtlpConfig.envBindings),
        OTEL_SERVICE_NAME: Config.String("OTEL_SERVICE_NAME").pipe(Config.withDefault("workshop"))
      },
      assets: {
        directory: "./dist",
        notFoundHandling: "single-page-application" as const,
        runWorkerFirst: ["/api/*"],
        // Embeds sit in iframes on any site (a Slidev deck); every other page keeps default framing.
        headers: `${EMBED_PAGE_PREFIX}*\n  Content-Security-Policy: frame-ancestors *\n`
      }
    }
  }),
  Effect.gen(function* () {
    const workshops = yield* WorkshopObject
    const forward = Effect.fn("Worker.forward", { kind: "client" })(function* (
      request: HttpServerRequest.HttpServerRequest
    ) {
      const workshop = workshops.getByName(WORKSHOP_OBJECT_NAME, { locationHint: WORKSHOP_LOCATION_HINT })
      // `stub.fetch` adds no trace context: pass this span on, so the object's spans nest under it.
      const traceparent = yield* Telemetry.currentTraceparent
      return yield* workshop.fetch(
        traceparent === undefined
          ? request
          : request.modify({ headers: Headers.set(request.headers, "traceparent", traceparent) })
      )
    })

    return {
      fetch: Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest
        if (HttpTracing.isOtlpProxyRequest(request)) {
          return yield* relayOtlp(request)
        }
        return yield* forward(request)
      }).pipe(HttpTracing.tracedFromQuery)
    }
  }).pipe(
    // The init Effect is the Worker's entry point: Alchemy reads the per-event telemetry layer from here.
    // @effect-diagnostics-next-line strictEffectProvide:off
    Effect.provide(Alchemy.Telemetry.layer(HttpTracing.EventLayer))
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
  return Effect.gen(function* () {
    if (request.url === OTLP_PROXY_STATUS_PATH && request.method === "GET") {
      const target = yield* OtlpConfig.OtlpTarget.pipe(Effect.orElseSucceed(() => Option.none()))
      const accepting = Option.isSome(target) && (yield* collectorAccepts(target.value))
      return HttpServerResponse.jsonUnsafe({ accepting }, { headers: { "cache-control": "no-store" } })
    }
    return yield* Alchemy.Telemetry.relay()
  }).pipe(Effect.provideServiceEffect(ConfigProvider.ConfigProvider, Cloudflare.WorkerConfigProvider()))
}

/** Whether the collector takes an empty trace export within two seconds. */
function collectorAccepts(target: OtlpConfig.OtlpTarget) {
  return Effect.gen(function* () {
    const client = (yield* HttpClient.HttpClient).pipe(HttpClient.filterStatusOk)
    yield* client.execute(
      HttpClientRequest.post(`${target.endpoint.replace(/\/$/, "")}/v1/traces`, {
        headers: OtlpConfig.headersOf(target)
      }).pipe(HttpClientRequest.bodyJsonUnsafe({ resourceSpans: [] }))
    )
    return true
  }).pipe(
    Effect.timeout("2 seconds"),
    Effect.orElseSucceed(() => false)
  )
}
