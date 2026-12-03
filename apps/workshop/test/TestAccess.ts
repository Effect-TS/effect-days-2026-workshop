/**
 * A stand-in for a Cloudflare Access team: a locally generated RS256 key pair
 * playing the team's published signing keys, and tokens shaped like the ones
 * Access issues.
 *
 * `identity` is the production Facilitator identity, wired to this team's keys
 * instead of fetching them from `https://<team domain>/cdn-cgi/access/certs`.
 */
import { Clock, Effect, Layer, Redacted, Schema } from "effect"
import { SecureRandom, Signature } from "effect/crypto"
import { Jwk, Jwks, Jwt } from "effect/jose"
import * as FacilitatorIdentity from "../src/server/FacilitatorIdentity.ts"

export const TEAM_DOMAIN = "effect-days.cloudflareaccess.com"
export const AUDIENCE = "workshop-facilitators-aud"

export interface TokenOptions {
  readonly email: string
  /** Defaults to the application audience. */
  readonly audience?: string | undefined
  /** Seconds until the token expires (negative: already expired). Defaults to a day, like an Access session. */
  readonly expiresInSeconds?: number | undefined
  /** Sign with a key the team never published. */
  readonly signedByStranger?: boolean | undefined
}

const SignatureLayer = Signature.layerWebCrypto.pipe(
  Layer.provide(SecureRandom.layerWebCrypto)
)

const AccessClaims = Schema.Struct({
  ...Jwt.RegisteredClaims.fields,
  email: Schema.String,
  type: Schema.String
})

export const makeTeam = Effect.gen(function*() {
  const teamKeys = yield* Jwk.generateKeyPair({
    algorithm: "RS256",
    kid: "team-key"
  })
  const strangerKeys = yield* Jwk.generateKeyPair({
    algorithm: "RS256",
    kid: "team-key"
  })
  const teamSigningKey = yield* Jwk.importPrivate(teamKeys.privateKey, "RS256")
  const strangerSigningKey = yield* Jwk.importPrivate(
    strangerKeys.privateKey,
    "RS256"
  )

  const identity = FacilitatorIdentity.CloudflareAccessIdentityLayer({
    teamDomain: TEAM_DOMAIN,
    audience: AUDIENCE
  }).pipe(
    Layer.provide(Jwks.layerLocal({ keys: [teamKeys.publicKey] })),
    Layer.provide(SignatureLayer)
  )

  const signToken = Effect.fnUntraced(
    function*(options: TokenOptions) {
      const now = Math.floor((yield* Clock.currentTimeMillis) / 1000)
      const token = yield* Jwt.sign(
        AccessClaims,
        {
          aud: [options.audience ?? AUDIENCE],
          email: options.email,
          sub: `sub-${options.email}`,
          iss: `https://${TEAM_DOMAIN}`,
          iat: now,
          nbf: now,
          exp: now + (options.expiresInSeconds ?? 24 * 60 * 60),
          type: "app"
        },
        options.signedByStranger === true ? strangerSigningKey : teamSigningKey
      )

      return Redacted.value(token)
    },
    Effect.provide(SignatureLayer),
    Effect.orDie
  )

  return { identity, signToken }
}).pipe(Effect.provide(SignatureLayer), Effect.orDie)
