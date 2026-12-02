/**
 * Anonymous Participants (ADR 0004). Joining checks the Join Code in constant
 * time and gives the device a signed, HttpOnly cookie carrying a random
 * Participant id that lasts 24 hours. Nothing is stored about a Participant.
 *
 * The cookie value is `<participant id>.<expires-at millis>.<HMAC-SHA256 tag>`,
 * so expiry is checked by the server (with the Effect clock), not only by the
 * browser.
 */
import { InvalidJoinCode, ParticipantId } from "@workshop/domain"
import { Clock, Context, Duration, Effect, Layer, Option, Redacted, Result } from "effect"
import { Digest, Mac, SecureRandom } from "effect/crypto"
import { Base64Url } from "effect/encoding"
import { HttpEffect, HttpServerRequest, HttpServerResponse } from "effect/http"
import { WorkshopConfig } from "./WorkshopConfig.ts"

export const PARTICIPANT_COOKIE = "workshop_participant"
export const PARTICIPANT_COOKIE_LIFETIME = Duration.hours(24)

export class ParticipantIdentity extends Context.Service<
  ParticipantIdentity,
  {
    /** Checks the Join Code and sets a fresh Participant cookie, keeping the id of a valid existing one. */
    readonly join: (
      joinCode: string
    ) => Effect.Effect<ParticipantId, InvalidJoinCode, HttpServerRequest.HttpServerRequest>
    /** The Participant making `request`, or none if the cookie is missing, tampered with or expired. */
    readonly identify: (request: HttpServerRequest.HttpServerRequest) => Effect.Effect<Option.Option<ParticipantId>>
  }
>()("workshop/ParticipantIdentity") {}

export const make = Effect.gen(function* () {
  const config = yield* WorkshopConfig
  const mac = yield* Mac.Mac
  const digest = yield* Digest.Digest
  const random = yield* SecureRandom.SecureRandom
  const key = yield* Mac.key(Mac.hmacSha256, encoder.encode(Redacted.value(config.participantCookieKey))).pipe(
    Effect.orDie
  )
  const expectedJoinCode = yield* digest.digest(Digest.sha256, encoder.encode(Redacted.value(config.joinCode)))
  const lifetimeMillis = Duration.toMillis(PARTICIPANT_COOKIE_LIFETIME)

  const sign = (payload: string) => mac.sign(key, encoder.encode(payload)).pipe(Effect.map(Base64Url.encode))

  const join = Effect.fn("ParticipantIdentity.join")(function* (joinCode: string) {
    // Hashing first gives both sides the same length for the timing-safe compare.
    const given = yield* digest.digest(Digest.sha256, encoder.encode(joinCode.trim()))
    if (joinCode.trim().length === 0 || !Mac.timingSafeEqual(given, expectedJoinCode)) {
      return yield* new InvalidJoinCode({ message: "This link isn't valid. Scan the QR code on the screen again." })
    }
    // A device that is already a Participant (scanning the QR code again) stays the same Participant.
    const existing = yield* identify(yield* HttpServerRequest.HttpServerRequest)
    const participantId = Option.isSome(existing) ? existing.value : ParticipantId.make(yield* random.uuidV4())
    const expiresAt = (yield* Clock.currentTimeMillis) + lifetimeMillis
    const payload = `${participantId}.${expiresAt}`
    const value = `${payload}.${yield* sign(payload).pipe(Effect.orDie)}`
    yield* HttpEffect.appendPreResponseHandler((_request, response) =>
      Effect.orDie(
        HttpServerResponse.setCookie(response, PARTICIPANT_COOKIE, value, {
          httpOnly: true,
          secure: true,
          sameSite: "lax",
          path: "/",
          maxAge: PARTICIPANT_COOKIE_LIFETIME
        })
      )
    )
    return participantId
  })

  const identify = (request: HttpServerRequest.HttpServerRequest) =>
    Effect.gen(function* () {
      const parsed = parseCookie(request.cookies[PARTICIPANT_COOKIE])
      if (Option.isNone(parsed)) {
        return Option.none<ParticipantId>()
      }
      const { participantId, expiresAt, tag } = parsed.value
      const valid = yield* mac.verify(key, tag, encoder.encode(`${participantId}.${expiresAt}`))
      const now = yield* Clock.currentTimeMillis
      return valid && now < expiresAt ? Option.some(ParticipantId.make(participantId)) : Option.none<ParticipantId>()
    }).pipe(Effect.orDie)

  return ParticipantIdentity.of({ join, identify })
})

export const ParticipantIdentityLayer = Layer.effect(ParticipantIdentity, make).pipe(
  Layer.provide([Mac.layerWebCrypto, Digest.layerWebCrypto]),
  Layer.provide(SecureRandom.layerWebCrypto)
)

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const encoder = new TextEncoder()

function parseCookie(
  value: string | undefined
): Option.Option<{ readonly participantId: string; readonly expiresAt: number; readonly tag: Uint8Array }> {
  const parts = value?.split(".") ?? []
  const [participantId, expiresAtText, tagText] = parts
  if (parts.length !== 3 || participantId === undefined || expiresAtText === undefined || tagText === undefined) {
    return Option.none()
  }
  const expiresAt = Number(expiresAtText)
  const tag = Base64Url.decode(tagText)
  if (participantId.length === 0 || !Number.isSafeInteger(expiresAt) || Result.isFailure(tag)) {
    return Option.none()
  }
  return Option.some({ participantId, expiresAt, tag: tag.success })
}
