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
import { AuthRejected } from "./Auth.ts"
import * as Telemetry from "./Telemetry.ts"
import { WorkshopConfig } from "./WorkshopConfig.ts"
import { WorkshopRoom } from "./WorkshopRoom.ts"

export const PARTICIPANT_COOKIE = "workshop_participant"
export const PARTICIPANT_COOKIE_LIFETIME = Duration.hours(24)

export class ParticipantIdentity extends Context.Service<
  ParticipantIdentity,
  {
    readonly join: (
      joinCode: string
    ) => Effect.Effect<
      Participant,
      InvalidJoinCode,
      HttpServerRequest.HttpServerRequest
    >
    readonly identify: (
      request: HttpServerRequest.HttpServerRequest
    ) => Effect.Effect<Participant, AuthRejected>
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

      // A returning device keeps its Participant id even when its cookie is
      // for an earlier Join Code.
      const existing = yield* Effect.option(
        identify(yield* HttpServerRequest.HttpServerRequest)
      )
      const returning = Option.isSome(existing)
      const participantId = returning
        ? existing.value.id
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
        return yield* new AuthRejected({ reason: "missing" })
      }

      const maybeParsed = parseCookie(cookie)
      if (Option.isNone(maybeParsed)) {
        return yield* new AuthRejected({ reason: "malformed" })
      }

      const { participantId, expiresAt, joinCodeVersion, tag } =
        maybeParsed.value
      const verified = yield* mac
        .verify(
          key,
          tag,
          encoder.encode(`${participantId}.${expiresAt}.${joinCodeVersion}`)
        )
        .pipe(Effect.orDie)
      if (!verified) {
        return yield* new AuthRejected({ reason: "invalid" })
      }

      if ((yield* Clock.currentTimeMillis) >= expiresAt) {
        return yield* new AuthRejected({ reason: "expired" })
      }

      return Participant.make({
        id: ParticipantId.make(participantId),
        joinCodeVersion: JoinCodeVersion.make(joinCodeVersion)
      })
    }
  )

  return ParticipantIdentity.of({ join, identify })
})

export const ParticipantIdentityLayer = Layer.effect(ParticipantIdentity, make)
  .pipe(
    Layer.provide(Mac.layerWebCrypto),
    Layer.provide(SecureRandom.layerWebCrypto)
  )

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
