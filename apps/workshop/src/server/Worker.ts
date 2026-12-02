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
 * configured), Alchemy exports each event's traces, logs and metrics there. The Worker
 * also proxies the browser's OTLP posts to it (`OTLP_PROXY_PREFIX`), so they
 * never wake the Durable Object.
 */
import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Alchemy from "alchemy"
import { EMBED_PAGE_PREFIX, OTLP_PROXY_PREFIX, OTLP_PROXY_STATUS_PATH } from "@workshop/domain"
import { Config, ConfigProvider, Effect, Option } from "effect"
import {
  Headers,
  HttpClient,
  HttpClientRequest,
  HttpMiddleware,
  HttpServerRequest,
  HttpServerResponse,
  HttpTraceContext
} from "effect/http"
import { OtlpProxy } from "effect/observability"
import { WORKSHOP_DOMAIN } from "./FacilitatorAccess.ts"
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
        ...(yield* Telemetry.envBindings),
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
      const span = yield* Effect.option(Effect.currentSpan)
      const traceparent = Option.isSome(span) ? HttpTraceContext.toHeaders(span.value).traceparent : undefined
      return yield* workshop.fetch(
        traceparent === undefined
          ? request
          : request.modify({ headers: Headers.set(request.headers, "traceparent", traceparent) })
      )
    })

    return {
      fetch: Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest
        if (Telemetry.isOtlpProxyRequest(request)) {
          return yield* proxyOtlp(request)
        }
        return yield* forward(request)
      }).pipe(tracedFromQuery)
    }
  }).pipe(
    // The init Effect is the Worker's entry point: Alchemy reads the per-event telemetry layer from here.
    // @effect-diagnostics-next-line strictEffectProvide:off
    Effect.provide(Alchemy.Telemetry.layer(Telemetry.EventLayer))
  )
) {}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/**
 * Forwards a browser's OTLP post to the configured collector, or 404 when
 * none is configured, and answers the browser's status probe
 * (`OTLP_PROXY_STATUS_PATH`). Not traced (`Telemetry.EventLayer`).
 */
function proxyOtlp(request: HttpServerRequest.HttpServerRequest) {
  return Effect.gen(function* () {
    const env = yield* Cloudflare.WorkerConfigProvider()
    const [endpoint, headers] = yield* Effect.all([Telemetry.OtlpEndpoint, Telemetry.OtlpHeaders]).pipe(
      Effect.provideService(ConfigProvider.ConfigProvider, env),
      Effect.orElseSucceed(() => ["", ""] as const)
    )
    if (request.url === OTLP_PROXY_STATUS_PATH && request.method === "GET") {
      const accepting = endpoint !== "" && (yield* collectorAccepts(endpoint, headers))
      return HttpServerResponse.jsonUnsafe({ accepting }, { headers: { "cache-control": "no-store" } })
    }
    const signal = OTLP_SIGNALS.find((signal) => request.url === `${OTLP_PROXY_PREFIX}/v1/${signal}`)
    if (endpoint === "" || signal === undefined) {
      return HttpServerResponse.empty({ status: 404 })
    }
    if (request.method !== "POST") {
      return HttpServerResponse.empty({ status: 405 })
    }
    const handlers = yield* OtlpProxy.make({ baseUrl: endpoint, headers: Telemetry.parseOtlpHeaders(headers) })
    return yield* handlers[signal]
  })
}

/** Whether the collector takes an empty trace export within two seconds. */
function collectorAccepts(endpoint: string, headers: string) {
  return Effect.gen(function* () {
    const client = (yield* HttpClient.HttpClient).pipe(HttpClient.filterStatusOk)
    yield* client.execute(
      HttpClientRequest.post(`${endpoint.replace(/\/$/, "")}/v1/traces`, {
        headers: Telemetry.parseOtlpHeaders(headers)
      }).pipe(HttpClientRequest.bodyJsonUnsafe({ resourceSpans: [] }))
    )
    return true
  }).pipe(
    Effect.timeout("2 seconds"),
    Effect.orElseSucceed(() => false)
  )
}

/**
 * Browsers can't set headers on a WebSocket upgrade, so a live socket may
 * carry its client span's `traceparent` as a query parameter. When it does
 * (and there is no header), trace the request from it, as
 * `HttpMiddleware.tracer` would from the header; `Telemetry.EventLayer`
 * leaves such requests to this.
 */
function tracedFromQuery<E, R>(
  handler: Effect.Effect<HttpServerResponse.HttpServerResponse, E, R | HttpServerRequest.HttpServerRequest>
) {
  return Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest
    const traceparent = Telemetry.queryTraceparent(request)
    if (Option.isNone(traceparent)) {
      return yield* handler
    }
    return yield* HttpMiddleware.tracer(handler).pipe(
      Effect.provideService(
        HttpServerRequest.HttpServerRequest,
        request.modify({ headers: Headers.set(request.headers, "traceparent", traceparent.value) })
      ),
      Effect.provideService(HttpMiddleware.TracerDisabledWhen, Telemetry.isOtlpProxyRequest)
    )
  })
}

const OTLP_SIGNALS = ["traces", "logs", "metrics"] as const
