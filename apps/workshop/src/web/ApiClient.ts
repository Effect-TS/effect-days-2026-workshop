import { Api, STAND_IN_FACILITATOR_COOKIE, STAND_IN_FACILITATOR_HEADER } from "@workshop/domain"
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

/**
 * Browsers can't add the stand-in header to a WebSocket, so on localhost the
 * Presenter View's live socket signs in with the stand-in cookie instead. Off
 * localhost it does nothing; the deployed app ignores the cookie anyway and
 * trusts only Cloudflare Access.
 */
export function setStandInFacilitatorCookie(): void {
  if (location.hostname !== "localhost" && location.hostname !== "127.0.0.1") return
  document.cookie = `${STAND_IN_FACILITATOR_COOKIE}=${encodeURIComponent(STAND_IN_FACILITATOR_EMAIL)}; path=/api/live/presentations; SameSite=Strict`
}
