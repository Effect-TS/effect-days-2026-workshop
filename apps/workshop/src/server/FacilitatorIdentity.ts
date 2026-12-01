/**
 * Decides whether a request comes from a Facilitator (ADR 0004).
 *
 * Only the stand-in exists so far: it trusts a plain header carrying an
 * email. The Cloudflare Access implementation replaces it in production.
 */
import { Facilitator, STAND_IN_FACILITATOR_HEADER } from "@workshop/domain"
import { Context, Effect, Layer, Option } from "effect"
import type { HttpServerRequest } from "effect/http"

export class FacilitatorIdentity extends Context.Service<
  FacilitatorIdentity,
  {
    /** The Facilitator making `request`, or none. */
    readonly identify: (request: HttpServerRequest.HttpServerRequest) => Effect.Effect<Option.Option<Facilitator>>
  }
>()("workshop/FacilitatorIdentity") {}

/** Trusts `STAND_IN_FACILITATOR_HEADER`. For local dev and tests only. */
export const layerStandIn = Layer.succeed(
  FacilitatorIdentity,
  FacilitatorIdentity.of({
    identify: (request) =>
      Effect.succeed(
        Option.fromNullishOr(request.headers[STAND_IN_FACILITATOR_HEADER]).pipe(
          Option.map((email) => email.trim()),
          Option.filter((email) => email.length > 0),
          Option.map((email) => new Facilitator({ email }))
        )
      )
  })
)
