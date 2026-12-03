/**
 * Anonymous Participants (ADR 0004). Joining checks the Join Code (in the
 * Workshop room service, which holds the current one) and gives the device a
 * signed, HttpOnly cookie carrying a random Participant id that lasts 24
 * hours. Nothing is stored about a Participant.
 *
 * The cookie value is
 * `<participant id>.<expires-at millis>.<Join Code version>.<HMAC-SHA256 tag>`,
 * so expiry is checked by the server (with the Effect clock), not only by the
 * browser. Checking the signature and expiry needs no state; whether the Join
 * Code version is still the current one is checked by the room service on
 * every Participant call (`JoinCodeChanged`), so changing the Join Code signs
 * every Participant out.
 */
import {
  type InvalidJoinCode,
  JoinCodeVersion,
  Participant,
  ParticipantId
} from "@workshop/domain"
import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Redacted,
  Result
} from "effect"
import { Mac, SecureRandom } from "effect/crypto"
import { Base64Url } from "effect/encoding"
import { HttpEffect, HttpServerRequest, HttpServerResponse } from "effect/http"
import type * as Auth from "./Auth.ts"
import * as Telemetry from "./Telemetry.ts"
import { WorkshopConfig } from "./WorkshopConfig.ts"
import { WorkshopRoom } from "./WorkshopRoom.ts"

export const PARTICIPANT_COOKIE = "workshop_participant"
export const PARTICIPANT_COOKIE_LIFETIME = Duration.hours(24)

export class ParticipantIdentity extends Context.Service<
  ParticipantIdentity,
  {
    /**
     * Checks the Join Code and sets a fresh Participant cookie for its
     * current version, keeping the id of an existing one that is signed and
     * unexpired (even if it was for an earlier Join Code).
     */
    readonly join: (
      joinCode: string
    ) => Effect.Effect<
      Participant,
      InvalidJoinCode,
      HttpServerRequest.HttpServerRequest
    >
    /**
     * The Participant making `request`, or why not: the cookie is `missing`,
     * `malformed`, `invalid` (tampered with or signed with another key) or
     * `expired`.
     */
    readonly identify: (
      request: HttpServerRequest.HttpServerRequest
    ) => Effect.Effect<Result.Result<Participant, Auth.AuthReason>>
  }
>()("workshop/ParticipantIdentity") {}

export const make = Effect.gen(function*() {
  const config = yield* WorkshopConfig
  const room = yield* WorkshopRoom
  const mac = yield* Mac.Mac
  const random = yield* SecureRandom.SecureRandom
  const key = yield* Mac.key(
    Mac.hmacSha256,
    encoder.encode(Redacted.value(config.participantCookieKey))
  ).pipe(
    Effect.orDie
  )
  const lifetimeMillis = Duration.toMillis(PARTICIPANT_COOKIE_LIFETIME)

  const sign = (payload: string) =>
    mac.sign(key, encoder.encode(payload)).pipe(Effect.map(Base64Url.encode))

  const join = Effect.fn("ParticipantIdentity.join")(
    function*(joinCode: string) {
      const joinCodeVersion = yield* room
        .verifyJoinCode(joinCode)
        .pipe(Effect.tapError(() =>
          Telemetry.count(Telemetry.joins, {
            outcome: "InvalidJoinCode",
            returning: "false"
          })
        ))

      // A device that is already a Participant (scanning the QR code again, or
      // joining again after the Join Code changed) stays the same Participant.
      const existing = yield* identify(
        yield* HttpServerRequest.HttpServerRequest
      )
      const returning = Result.isSuccess(existing)
      const participantId = returning
        ? existing.success.id
        : ParticipantId.make(yield* random.uuidV4())

      yield* Effect.annotateCurrentSpan({
        [Telemetry.Attr.participantId]: participantId,
        [Telemetry.Attr.joinReturning]: returning,
        [Telemetry.Attr.joinCodeVersion]: joinCodeVersion
      })
      yield* Telemetry.count(Telemetry.joins, {
        outcome: "joined",
        returning: String(returning)
      })

      const expiresAt = (yield* Clock.currentTimeMillis) + lifetimeMillis
      const payload = `${participantId}.${expiresAt}.${joinCodeVersion}`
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

      return Participant.make({ id: participantId, joinCodeVersion })
    }
  )

  const identify = Effect.fnUntraced(
    function*(request: HttpServerRequest.HttpServerRequest) {
      const cookie = request.cookies[PARTICIPANT_COOKIE]
      if (cookie === undefined || cookie.length === 0) {
        return Result.fail<Auth.AuthReason>("missing")
      }

      const maybeParsed = parseCookie(cookie)
      if (Option.isNone(maybeParsed)) {
        return Result.fail<Auth.AuthReason>("malformed")
      }

      const { participantId, expiresAt, joinCodeVersion, tag } =
        maybeParsed.value
      if (
        !(yield* mac.verify(
          key,
          tag,
          encoder.encode(`${participantId}.${expiresAt}.${joinCodeVersion}`)
        ))
      ) {
        return Result.fail<Auth.AuthReason>("invalid")
      }

      if ((yield* Clock.currentTimeMillis) >= expiresAt) {
        return Result.fail<Auth.AuthReason>("expired")
      }

      return Result.succeed(
        Participant.make({
          id: ParticipantId.make(participantId),
          joinCodeVersion: JoinCodeVersion.make(joinCodeVersion)
        })
      )
    },
    Effect.orDie
  )

  return ParticipantIdentity.of({ join, identify })
})

export const ParticipantIdentityLayer = Layer.effect(ParticipantIdentity, make)
  .pipe(
    Layer.provide(Mac.layerWebCrypto),
    Layer.provide(SecureRandom.layerWebCrypto)
  )

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const encoder = new TextEncoder()

function parseCookie(value: string): Option.Option<{
  readonly participantId: string
  readonly expiresAt: number
  readonly joinCodeVersion: number
  readonly tag: Uint8Array
}> {
  const parts = value.split(".")
  const [participantId, expiresAtText, versionText, tagText] = parts
  if (
    parts.length !== 4 ||
    participantId === undefined ||
    expiresAtText === undefined ||
    versionText === undefined ||
    tagText === undefined
  ) {
    return Option.none()
  }

  const expiresAt = Number(expiresAtText)
  const joinCodeVersion = Number(versionText)
  const tag = Base64Url.decode(tagText)
  if (
    participantId.length === 0 ||
    !Number.isSafeInteger(expiresAt) ||
    !Number.isSafeInteger(joinCodeVersion) ||
    Result.isFailure(tag)
  ) {
    return Option.none()
  }

  return Option.some({
    participantId,
    expiresAt,
    joinCodeVersion,
    tag: tag.success
  })
}
