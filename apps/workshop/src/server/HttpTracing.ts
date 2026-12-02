/**
 * How HTTP requests are traced in the Worker and the Durable Object: server
 * span names, which requests aren't traced, what gets redacted, and the live
 * socket `traceparent` that arrives as a query parameter.
 *
 * Alchemy runs `HttpMiddleware.tracer` for every request; {@link EventLayer}
 * configures it, per event, through `Alchemy.Telemetry.layer`.
 */
import {
  Api,
  CLOUDFLARE_ACCESS_JWT_HEADER,
  LIVE_TRACEPARENT_PARAM,
  LiveRoutes,
  OTLP_PROXY_PREFIX,
  STAND_IN_FACILITATOR_COOKIE,
  STAND_IN_FACILITATOR_HEADER
} from "@workshop/domain"
import { Effect, Layer, Option } from "effect"
import {
  FindMyWay,
  Headers,
  HttpMiddleware,
  HttpServerRequest,
  type HttpServerResponse,
  HttpTraceContext,
  UrlParams
} from "effect/http"
import { HttpApi } from "effect/http-api"

/**
 * The per-event layer for `Alchemy.Telemetry.layer`: server spans named
 * `METHOD /route/:template`, no spans for the OTLP relay or for requests
 * {@link tracedFromQuery} traces, and the sensitive header and query
 * parameter names redacted wherever they are rendered.
 */
export const EventLayer = Layer.suspend(() =>
  Layer.mergeAll(
    Layer.succeed(HttpMiddleware.SpanNameGenerator, serverSpanName),
    Layer.succeed(
      HttpMiddleware.TracerDisabledWhen,
      (request: HttpServerRequest.HttpServerRequest) =>
        isOtlpProxyRequest(request) || Option.isSome(queryTraceparent(request))
    ),
    Layer.succeed(Headers.CurrentRedactedNames, REDACTED_HEADERS),
    Layer.succeed(UrlParams.CurrentRedactedNames, REDACTED_URL_PARAMS)
  )
)

/** `METHOD /route/:template` for a known route, else just the method. Never raw ids or query strings. */
export const serverSpanName = (request: HttpServerRequest.HttpServerRequest): string => {
  const found = routes.find(request.method, request.url)
  return found === undefined ? request.method : `${request.method} ${found.handler}`
}

/** True for a browser's telemetry post to the OTLP relay, which must not be traced itself. */
export const isOtlpProxyRequest = (request: HttpServerRequest.HttpServerRequest) =>
  request.url === OTLP_PROXY_PREFIX || request.url.startsWith(`${OTLP_PROXY_PREFIX}/`)

/**
 * The valid `traceparent` a WebSocket upgrade carries as a query parameter
 * (browsers can't set its headers), when it has no `traceparent` header.
 */
export const queryTraceparent = (request: HttpServerRequest.HttpServerRequest): Option.Option<string> => {
  if (request.headers["traceparent"] !== undefined || request.headers["upgrade"]?.toLowerCase() !== "websocket") {
    return Option.none()
  }
  const query = request.url.indexOf("?")
  if (query === -1) return Option.none()
  const value = new URLSearchParams(request.url.slice(query + 1)).get(LIVE_TRACEPARENT_PARAM)
  if (value === null) return Option.none()
  return Option.map(HttpTraceContext.w3c(Headers.fromInput({ traceparent: value })), () => value)
}

/**
 * Traces a live socket upgrade from its query {@link queryTraceparent}, as
 * `HttpMiddleware.tracer` would from the header. Alchemy's tracer runs before
 * the handler sees the request, so {@link EventLayer} turns it off for these
 * requests and the Worker's handler traces them with this instead. Other
 * requests pass through.
 */
export const tracedFromQuery = Effect.fnUntraced(function* <E, R>(
  handler: Effect.Effect<HttpServerResponse.HttpServerResponse, E, R | HttpServerRequest.HttpServerRequest>
) {
  const request = yield* HttpServerRequest.HttpServerRequest
  const traceparent = queryTraceparent(request)
  if (Option.isNone(traceparent)) {
    return yield* handler
  }
  return yield* HttpMiddleware.tracer(handler).pipe(
    Effect.provideService(
      HttpServerRequest.HttpServerRequest,
      request.modify({ headers: Headers.set(request.headers, "traceparent", traceparent.value) })
    ),
    Effect.provideService(HttpMiddleware.TracerDisabledWhen, isOtlpProxyRequest)
  )
})

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const REDACTED_HEADERS: ReadonlyArray<string> = [
  "authorization",
  "cookie",
  "set-cookie",
  "x-api-key",
  CLOUDFLARE_ACCESS_JWT_HEADER,
  STAND_IN_FACILITATOR_HEADER
]

/**
 * Effect's defaults plus the Join Code link's `code`, the stand-in Facilitator
 * cookie name, and a live socket's `traceparent`, which the span's parent
 * already records.
 */
const REDACTED_URL_PARAMS: ReadonlyArray<string> = [
  "X-Amz-Signature",
  "X-Amz-Credential",
  "X-Amz-Security-Token",
  "AWSAccessKeyId",
  "Signature",
  "sig",
  "X-Goog-Signature",
  "code",
  STAND_IN_FACILITATOR_COOKIE,
  LIVE_TRACEPARENT_PARAM
]

/** Every traced route's template, for span names: the HttpApi endpoints and the live sockets. */
const routes = (() => {
  const router = FindMyWay.make<string>()
  HttpApi.reflect(Api, {
    onGroup: () => {},
    onEndpoint: ({ endpoint }) => {
      if (isPathInput(endpoint.path)) router.on(endpoint.method, endpoint.path, endpoint.path)
    }
  })
  for (const path of Object.values(LiveRoutes)) {
    router.on("GET", path, path)
  }
  return router
})()

function isPathInput(path: string): path is FindMyWay.PathInput {
  return path.startsWith("/")
}
