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

export const EventLayer = Layer.suspend(() =>
  Layer.mergeAll(
    Layer.succeed(HttpMiddleware.SpanNameGenerator, serverSpanName),
    Layer.succeed(HttpMiddleware.TracerDisabledWhen, isOtlpProxyRequest),
    Layer.succeed(Headers.CurrentRedactedNames, REDACTED_HEADERS),
    Layer.succeed(UrlParams.CurrentRedactedNames, REDACTED_URL_PARAMS)
  )
)

export const serverSpanName = (
  request: HttpServerRequest.HttpServerRequest
): string => {
  const found = routes.find(request.method, request.url)
  return found === undefined
    ? request.method
    : `${request.method} ${found.handler}`
}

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
