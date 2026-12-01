import { Api, STAND_IN_FACILITATOR_HEADER } from "@workshop/domain"
import { HttpClient, HttpClientRequest } from "effect/http"
import { HttpApiClient } from "effect/http-api"

/**
 * The email the Dashboard signs in with through the stand-in Facilitator
 * identity in local dev. The deployed Worker ignores it: there Cloudflare
 * Access signs the Facilitator in and adds its own JWT to each request.
 */
export const STAND_IN_FACILITATOR_EMAIL = "facilitator@localhost"

/** The typed client for the Workshop HTTP API, served from the same origin as the page. */
export const makeApiClient = HttpApiClient.make(Api, {
  baseUrl: location.origin,
  transformClient: HttpClient.mapRequest(
    HttpClientRequest.setHeader(STAND_IN_FACILITATOR_HEADER, STAND_IN_FACILITATOR_EMAIL)
  )
})
