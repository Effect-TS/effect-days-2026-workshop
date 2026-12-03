/**
 * Decides whether a request comes from a Facilitator (ADR 0004).
 *
 * In production Cloudflare Access signs the Facilitator in and adds a signed
 * JWT to each request; `CloudflareAccessIdentityLayer` verifies it. In local dev and
 * tests there is no Access in front of the app, so `StandInIdentityLayer` trusts a
 * plain header carrying an email instead.
 */
import {
  CLOUDFLARE_ACCESS_JWT_HEADER,
  Facilitator,
  STAND_IN_FACILITATOR_HEADER
} from "@workshop/domain"
import { Config, Context, Effect, Layer, Match, Result, Schema } from "effect"
import { SecureRandom, Signature } from "effect/crypto"
import { FetchHttpClient, type HttpServerRequest } from "effect/http"
import { JoseError, Jwks, Jwt } from "effect/jose"
import type * as Auth from "./Auth.ts"

export class FacilitatorIdentity extends Context.Service<
  FacilitatorIdentity,
  {
    /**
     * The Facilitator making `request`, or why not. Fails only when the
     * identity can't be checked at all (the Access signing keys can't be
     * fetched): a fault, not a bad token.
     */
    readonly identify: (
      request: HttpServerRequest.HttpServerRequest
    ) => Effect.Effect<
      Result.Result<Facilitator, Auth.AuthReason>,
      JoseError.JoseError
    >
  }
>()("workshop/FacilitatorIdentity") {}

/**
 * The Facilitator identity chosen by config. Cloudflare Access, configured by
 * `CLOUDFLARE_ACCESS_TEAM_DOMAIN` and `CLOUDFLARE_ACCESS_AUD`, unless
 * `ALCHEMY_DEV` is true, which only `alchemy dev` sets.
 * Missing Access config is a defect: the API stays closed rather than letting
 * anyone in.
 */
export const FacilitatorIdentityLayer = Layer.unwrap(
  Effect.gen(function*() {
    const standIn = yield* Config.Boolean("ALCHEMY_DEV").pipe(
      Config.withDefault(false)
    )
    if (standIn) {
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

/** Trusts `STAND_IN_FACILITATOR_HEADER`. For local dev and tests only. */
export const StandInIdentityLayer = Layer.succeed(
  FacilitatorIdentity,
  FacilitatorIdentity.of({
    identify: Effect.fnUntraced(function*(request) {
      const email = request.headers[STAND_IN_FACILITATOR_HEADER]
      if (email === undefined) {
        return Result.fail<Auth.AuthReason>("missing")
      }

      const trimmed = email.trim()
      return trimmed.length === 0
        ? Result.fail<Auth.AuthReason>("malformed")
        : Result.succeed(Facilitator.make({ email: trimmed }))
    })
  })
)

export interface CloudflareAccessOptions {
  /** The Access team domain, e.g. `effect-days.cloudflareaccess.com`. */
  readonly teamDomain: string
  /** The audience (AUD) tag of the Facilitators' Access application. */
  readonly audience: string
}

/**
 * Verifies the JWT Cloudflare Access adds in `CLOUDFLARE_ACCESS_JWT_HEADER`
 * against the team's signing keys (`Jwks`) and the application audience, and
 * reads the Facilitator's email from it. Anything else is not a Facilitator.
 */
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
            return Effect.succeed(Result.fail("missing"))
          }

          return Jwt.verifyWithKeySet(AccessClaims, token, verifyOptions).pipe(
            Effect.map(({ claims }) =>
              Result.succeed(Facilitator.make({ email: claims.email }))
            ),
            // A key set that can't be fetched stays a failure: a fault, not a bad token.
            Effect.catchIf(
              (error) => !isKeySetUnavailable(error),
              (error) => Effect.succeed(Result.fail(rejectionReason(error)))
            ),
            Effect.provideContext(services)
          )
        })
      })
    })
  )

/** The claims of an Access application token this app relies on. */
const AccessClaims = Schema.Struct({
  email: Schema.NonEmptyString
})

/** Why Access's token was refused, for telemetry only: every reason gets the same `Unauthorized`. */
function rejectionReason(error: Jwt.JwtError): Auth.AuthReason {
  if (!JoseError.isJoseError(error)) {
    return "invalid"
  }

  return Match.value(error.reason).pipe(
    Match.withReturnType<Auth.AuthReason>(),
    Match.tag("InvalidToken", () => "malformed"),
    Match.tag("KeyNotFound", () => "unknown"),
    Match.tag(
      "ClaimValidationFailed",
      (reason) => (reason.reason === "expired" ? "expired" : "invalid")
    ),
    // Every other reason is a token that didn't verify.
    Match.orElse(() => "invalid")
  )
}

function isKeySetUnavailable(
  error: Jwt.JwtError
): error is JoseError.JoseError {
  return JoseError.isJoseError(error) &&
    error.reason._tag === "KeySetUnavailable"
}
