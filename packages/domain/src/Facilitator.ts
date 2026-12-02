/**
 * Who a Facilitator is to the API, and the middleware that guards every
 * Facilitator endpoint.
 */
import { Context, Schema } from "effect"
import { HttpApiError, HttpApiMiddleware } from "effect/http-api"

export const Facilitator = Schema.Struct({
  email: Schema.String
})
export type Facilitator = typeof Facilitator.Type

/** The Facilitator making the current request, provided by `FacilitatorAuthorization`. */
export class CurrentFacilitator extends Context.Service<CurrentFacilitator, Facilitator>()(
  "workshop/CurrentFacilitator"
) {}

/** Fails with `Unauthorized` unless the request comes from a Facilitator. */
export class FacilitatorAuthorization extends HttpApiMiddleware.Service<
  FacilitatorAuthorization,
  { provides: CurrentFacilitator }
>()("workshop/FacilitatorAuthorization", {
  error: HttpApiError.Unauthorized
}) {}

/**
 * The header the stand-in Facilitator identity trusts, carrying a plain email.
 * Only for local dev and tests, until Cloudflare Access replaces it.
 */
export const STAND_IN_FACILITATOR_HEADER = "x-stand-in-facilitator-email"

/**
 * The cookie the stand-in Facilitator identity also trusts, carrying a plain
 * (URI-encoded) email. Browsers can't add headers to a WebSocket upgrade, so
 * the Presenter View's live socket signs in with it in local dev. Cloudflare
 * Access ignores it.
 */
export const STAND_IN_FACILITATOR_COOKIE = "workshop_stand_in_facilitator"

/**
 * The header Cloudflare Access adds to every request it lets through, carrying
 * the signed Access JWT for the signed-in Facilitator.
 */
export const CLOUDFLARE_ACCESS_JWT_HEADER = "cf-access-jwt-assertion"
