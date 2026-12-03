import { Context, Schema } from "effect"
import { HttpApiError, HttpApiMiddleware } from "effect/http-api"

export const Facilitator = Schema.Struct({
  email: Schema.String
})
export type Facilitator = typeof Facilitator.Type

export class CurrentFacilitator
  extends Context.Service<CurrentFacilitator, Facilitator>()(
    "workshop/CurrentFacilitator"
  )
{}

export class FacilitatorAuthorization extends HttpApiMiddleware.Service<
  FacilitatorAuthorization,
  { provides: CurrentFacilitator }
>()("workshop/FacilitatorAuthorization", {
  error: HttpApiError.Unauthorized
}) {}

export const STAND_IN_FACILITATOR_HEADER = "x-stand-in-facilitator-email"

export const CLOUDFLARE_ACCESS_JWT_HEADER = "cf-access-jwt-assertion"
