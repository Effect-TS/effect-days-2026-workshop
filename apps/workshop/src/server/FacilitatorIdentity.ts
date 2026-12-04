import {
  CLOUDFLARE_ACCESS_JWT_HEADER,
  Facilitator,
  STAND_IN_FACILITATOR_HEADER
} from "@workshop/domain"
import * as Alchemy from "alchemy"
import { Config, Context, Effect, Layer, Schema } from "effect"
import { SecureRandom, Signature } from "effect/crypto"
import { FetchHttpClient, type HttpServerRequest } from "effect/http"
import { JoseError, Jwks, Jwt } from "effect/jose"
import * as Auth from "./Auth.ts"

export class FacilitatorIdentity extends Context.Service<
  FacilitatorIdentity,
  {
    readonly identify: (
      request: HttpServerRequest.HttpServerRequest
    ) => Effect.Effect<Facilitator, Auth.AuthRejected | JoseError.JoseError>
  }
>()("workshop/FacilitatorIdentity") {}

// Only `alchemy dev` sets `ALCHEMY_DEV`; the stand-in trusts a plain header.
export const FacilitatorIdentityLayer = Layer.unwrap(
  Effect.gen(function*() {
    if (yield* Alchemy.ALCHEMY_DEV) {
      return StandInIdentityLayer
    }

    const options = yield* Config.all({
      teamDomain: Config.String("CLOUDFLARE_ACCESS_TEAM_DOMAIN"),
      audience: Config.String("CLOUDFLARE_ACCESS_AUD")
    })

    return CloudflareAccessIdentityLayer(options).pipe(
      Layer.provide(
        Jwks.layerRemote({
          url: `https://${options.teamDomain}/cdn-cgi/access/certs`
        })
      ),
      // The key set must come from the team domain itself, never a redirect.
      Layer.provide(FetchHttpClient.layer),
      Layer.provide(
        Layer.succeed(FetchHttpClient.RequestInit, { redirect: "manual" })
      ),
      Layer.provide(
        Signature.layerWebCrypto.pipe(
          Layer.provide(SecureRandom.layerWebCrypto)
        )
      )
    )
  })
).pipe(Layer.orDie)

export const StandInIdentityLayer = Layer.succeed(
  FacilitatorIdentity,
  FacilitatorIdentity.of({
    identify: Effect.fnUntraced(function*(request) {
      const email = request.headers[STAND_IN_FACILITATOR_HEADER]
      if (email === undefined) {
        return yield* new Auth.AuthRejected({ reason: "missing" })
      }

      const trimmed = email.trim()
      if (trimmed.length === 0) {
        return yield* new Auth.AuthRejected({ reason: "malformed" })
      }

      return Facilitator.make({ email: trimmed })
    })
  })
)

export interface CloudflareAccessOptions {
  readonly teamDomain: string
  readonly audience: string
}

export const CloudflareAccessIdentityLayer = (
  options: CloudflareAccessOptions
) =>
  Layer.effect(
    FacilitatorIdentity,
    Effect.gen(function*() {
      const services = yield* Effect.context<Jwks.Jwks | Signature.Signature>()
      const verifyOptions: Jwt.VerifyWithKeySetOptions = {
        algorithms: ["RS256"],
        audience: options.audience,
        issuer: `https://${options.teamDomain}`,
        requiredClaims: ["exp"]
      }

      return FacilitatorIdentity.of({
        identify: Effect.fn("FacilitatorIdentity.identify")((request) => {
          const token = request.headers[CLOUDFLARE_ACCESS_JWT_HEADER]
          if (token === undefined || token.length === 0) {
            return Effect.fail(new Auth.AuthRejected({ reason: "missing" }))
          }

          return Jwt.verifyWithKeySet(AccessClaims, token, verifyOptions).pipe(
            Effect.map(({ claims }) =>
              Facilitator.make({ email: claims.email })
            ),
            Effect.catchIf(
              (error) => !isKeySetUnavailable(error),
              (error) =>
                Effect.fail(
                  new Auth.AuthRejected({
                    reason: Auth.joseRejectionReason(error)
                  })
                )
            ),
            Effect.provideContext(services)
          )
        })
      })
    })
  )

const AccessClaims = Schema.Struct({
  email: Schema.NonEmptyString
})

function isKeySetUnavailable(
  error: Jwt.JwtError
): error is JoseError.JoseError {
  return JoseError.isJoseError(error) &&
    error.reason._tag === "KeySetUnavailable"
}
