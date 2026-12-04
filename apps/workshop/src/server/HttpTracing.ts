import {
  CLOUDFLARE_ACCESS_JWT_HEADER,
  OTLP_PROXY_PREFIX,
  STAND_IN_FACILITATOR_HEADER
} from "@workshop/domain"
import { Layer } from "effect"
import {
  Headers,
  HttpMiddleware,
  type HttpServerRequest,
  UrlParams
} from "effect/http"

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

export const EventLayer = Layer.mergeAll(
  Layer.succeed(HttpMiddleware.TracerDisabledWhen, isOtlpProxyRequest),
  Layer.succeed(Headers.CurrentRedactedNames, REDACTED_HEADERS),
  Layer.succeed(UrlParams.CurrentRedactedNames, REDACTED_URL_PARAMS)
)
