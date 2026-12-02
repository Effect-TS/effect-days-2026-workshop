/**
 * Decides whether a request comes from a Facilitator (ADR 0004).
 *
 * In production Cloudflare Access signs the Facilitator in and adds a signed
 * JWT to each request; `CloudflareAccessIdentityLayer` verifies it. In local dev and
 * tests there is no Access in front of the app, so `StandInIdentityLayer` trusts a
 * plain header (or, for WebSockets, a cookie) carrying an email instead.
 */
import {
  CLOUDFLARE_ACCESS_JWT_HEADER,
  Facilitator,
  STAND_IN_FACILITATOR_COOKIE,
  STAND_IN_FACILITATOR_HEADER
} from "@workshop/domain"
import { Config, Context, Effect, Layer, Option, Schema } from "effect"
import { SecureRandom, Signature } from "effect/crypto"
import { FetchHttpClient, type HttpServerRequest } from "effect/http"
import { Jwks, Jwt } from "effect/jose"

export class FacilitatorIdentity extends Context.Service<
  FacilitatorIdentity,
  {
    /** The Facilitator making `request`, or none. */
    readonly identify: (request: HttpServerRequest.HttpServerRequest) => Effect.Effect<Option.Option<Facilitator>>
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
  Effect.gen(function* () {
    const standIn = yield* Config.Boolean("ALCHEMY_DEV").pipe(Config.withDefault(false))
    if (standIn) {
      return StandInIdentityLayer
    }
    const options = yield* Config.all({
      teamDomain: Config.String("CLOUDFLARE_ACCESS_TEAM_DOMAIN"),
      audience: Config.String("CLOUDFLARE_ACCESS_AUD")
    })
    return CloudflareAccessIdentityLayer(options).pipe(
      Layer.provide(Jwks.layerRemote({ url: `https://${options.teamDomain}/cdn-cgi/access/certs` })),
      // The key set must come from the team domain itself, never a redirect.
      Layer.provide(FetchHttpClient.layer),
      Layer.provide(Layer.succeed(FetchHttpClient.RequestInit, { redirect: "manual" })),
      Layer.provide(Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)))
    )
  })
).pipe(Layer.orDie)

/**
 * Trusts `STAND_IN_FACILITATOR_HEADER`, or `STAND_IN_FACILITATOR_COOKIE` when
 * the header is missing (a browser's WebSocket upgrade). For local dev and
 * tests only.
 */
export const StandInIdentityLayer = Layer.succeed(
  FacilitatorIdentity,
  FacilitatorIdentity.of({
    identify: Effect.fnUntraced(function* (request) {
      return Option.fromNullishOr(
        request.headers[STAND_IN_FACILITATOR_HEADER] ?? request.cookies[STAND_IN_FACILITATOR_COOKIE]
      ).pipe(
        Option.map((email) => email.trim()),
        Option.filter((email) => email.length > 0),
        Option.map((email) => Facilitator.make({ email }))
      )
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
export const CloudflareAccessIdentityLayer = (options: CloudflareAccessOptions) =>
  Layer.effect(
    FacilitatorIdentity,
    Effect.gen(function* () {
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
            return Effect.succeedNone
          }
          return Jwt.verifyWithKeySet(AccessClaims, token, verifyOptions).pipe(
            Effect.map(({ claims }) => Option.some(Facilitator.make({ email: claims.email }))),
            Effect.catch(() => Effect.succeedNone),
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
