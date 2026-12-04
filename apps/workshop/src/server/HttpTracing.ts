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

export const isOtlpProxyRequest = (
  request: HttpServerRequest.HttpServerRequest
) =>
  request.url === OTLP_PROXY_PREFIX ||
  request.url.startsWith(`${OTLP_PROXY_PREFIX}/`)

const REDACTED_HEADERS: ReadonlyArray<string> = [
  "authorization",
  "cookie",
  "set-cookie",
  "x-api-key",
  CLOUDFLARE_ACCESS_JWT_HEADER,
  STAND_IN_FACILITATOR_HEADER
]

// Setting the names replaces Effect's defaults, so they are repeated here.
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

// The API's route templates, so a server span is named before routing runs.
const routeTemplates = (() => {
  const router = FindMyWay.make<string>()
  HttpApi.reflect(Api, {
    onGroup: () => {},
    onEndpoint: ({ endpoint }) => {
      // Every endpoint path starts with "/"; this spells that out for the type.
      const path = `/${endpoint.path.replace(/^\//, "")}` as const
      router.on(endpoint.method, path, path)
    }
  })
  return router
})()

const ROUTE_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const

/**
 * Names a server span `METHOD /route/:template`, as the browser names its
 * client spans, so both sides of a request share a name and no id leaks into
 * it. A CORS preflight takes the template of the route it asks about. A path
 * the API doesn't serve keeps the method alone.
 */
export const serverSpanName = (
  request: HttpServerRequest.HttpServerRequest
): string => {
  const path = request.url.split("?")[0] ?? request.url
  const methods = request.method === "OPTIONS"
    ? ROUTE_METHODS
    : [request.method]
  for (const method of methods) {
    const found = routeTemplates.find(method, path)
    if (found !== undefined) {
      return `${request.method} ${found.handler}`
    }
  }
  return request.method
}

export const EventLayer = Layer.mergeAll(
  Layer.succeed(HttpMiddleware.TracerDisabledWhen, isOtlpProxyRequest),
  Layer.succeed(HttpMiddleware.SpanNameGenerator, serverSpanName),
  Layer.succeed(Headers.CurrentRedactedNames, REDACTED_HEADERS),
  Layer.succeed(UrlParams.CurrentRedactedNames, REDACTED_URL_PARAMS)
)
