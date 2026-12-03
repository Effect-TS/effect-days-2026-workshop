/**
 * How HTTP requests are traced in the Worker: server span names, which
 * requests aren't traced, and what gets redacted. Live streams are ordinary
 * `fetch` requests, so their `traceparent` arrives as a header like any other.
 *
 * Alchemy runs `HttpMiddleware.tracer` for every request; {@link EventLayer}
 * configures it, per event, through `Alchemy.Telemetry.layer`.
 */
import {
  Api,
  CLOUDFLARE_ACCESS_JWT_HEADER,
  OTLP_PROXY_PREFIX,
  STAND_IN_FACILITATOR_HEADER
} from "@workshop/domain"
import { Layer } from "effect"
import {
  FindMyWay,
  Headers,
  HttpMiddleware,
  type HttpServerRequest,
  UrlParams
} from "effect/http"
import { HttpApi } from "effect/http-api"

/**
 * The per-event layer for `Alchemy.Telemetry.layer`: server spans named
 * `METHOD /route/:template`, no spans for the OTLP relay, and the sensitive
 * header and query parameter names redacted wherever they are rendered.
 */
export const EventLayer = Layer.suspend(() =>
  Layer.mergeAll(
    Layer.succeed(HttpMiddleware.SpanNameGenerator, serverSpanName),
    Layer.succeed(HttpMiddleware.TracerDisabledWhen, isOtlpProxyRequest),
    Layer.succeed(Headers.CurrentRedactedNames, REDACTED_HEADERS),
    Layer.succeed(UrlParams.CurrentRedactedNames, REDACTED_URL_PARAMS)
  )
)

/** `METHOD /route/:template` for a known route, else just the method. Never raw ids or query strings. */
export const serverSpanName = (
  request: HttpServerRequest.HttpServerRequest
): string => {
  const found = routes.find(request.method, request.url)
  return found === undefined
    ? request.method
    : `${request.method} ${found.handler}`
}

/** True for a browser's telemetry post to the OTLP relay, which must not be traced itself. */
export const isOtlpProxyRequest = (
  request: HttpServerRequest.HttpServerRequest
) =>
  request.url === OTLP_PROXY_PREFIX ||
  request.url.startsWith(`${OTLP_PROXY_PREFIX}/`)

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
 * Effect's defaults plus the Join Code link's `code`.
 */
const REDACTED_URL_PARAMS: ReadonlyArray<string> = [
  "X-Amz-Signature",
  "X-Amz-Credential",
  "X-Amz-Security-Token",
  "AWSAccessKeyId",
  "Signature",
  "sig",
  "X-Goog-Signature",
  "code"
]

/** Every traced route's template, for span names: the HttpApi endpoints, live streams included. */
const routes = (() => {
  const router = FindMyWay.make<string>()
  HttpApi.reflect(Api, {
    onGroup: () => {},
    onEndpoint: ({ endpoint }) => {
      if (isPathInput(endpoint.path)) {
        router.on(endpoint.method, endpoint.path, endpoint.path)
      }
    }
  })
  return router
})()

function isPathInput(path: string): path is FindMyWay.PathInput {
  return path.startsWith("/")
}
