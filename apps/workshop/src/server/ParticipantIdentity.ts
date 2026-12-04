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
  Schema
} from "effect"
import { Digest, Mac, SecureRandom } from "effect/crypto"
import { Base64Url } from "effect/encoding"
import { HttpEffect, HttpServerRequest, HttpServerResponse } from "effect/http"
import { JoseError, Jwk, Jwt } from "effect/jose"
import { AuthRejected, joseRejectionReason } from "./Auth.ts"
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
  // HS256 needs a 32-byte key; hashing the configured secret gives one
  // whatever its length.
  const digest = yield* Digest.Digest
  const keyBytes = yield* digest.digest(
    Digest.sha256,
    encoder.encode(Redacted.value(config.participantCookieKey))
  )
  const key = yield* Jwk.importSecret(
    Redacted.make({ kty: "oct", k: Base64Url.encode(keyBytes) } as const),
    "HS256"
  ).pipe(Effect.orDie)
  const lifetimeSeconds = Duration.toSeconds(PARTICIPANT_COOKIE_LIFETIME)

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

      const now = Math.floor((yield* Clock.currentTimeMillis) / 1000)
      const token = yield* Jwt.sign(
        CookieClaims,
        { sub: participantId, exp: now + lifetimeSeconds, joinCodeVersion },
        key
      ).pipe(Effect.provideService(Mac.Mac, mac), Effect.orDie)
      yield* HttpEffect.appendPreResponseHandler((_request, response) =>
        Effect.orDie(
          HttpServerResponse.setCookie(
            response,
            PARTICIPANT_COOKIE,
            Redacted.value(token),
            {
              httpOnly: true,
              secure: true,
              sameSite: "lax",
              path: "/",
              maxAge: PARTICIPANT_COOKIE_LIFETIME
            }
          )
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

      const { claims } = yield* Jwt.verify(CookieClaims, cookie, key, {
        requiredClaims: ["sub", "exp"]
      }).pipe(
        Effect.provideService(Mac.Mac, mac),
        Effect.catchIf(isCryptoFailure, Effect.die),
        Effect.mapError((error) =>
          new AuthRejected({ reason: joseRejectionReason(error) })
        )
      )

      return Participant.make({
        id: claims.sub,
        joinCodeVersion: claims.joinCodeVersion
      })
    }
  )

  return ParticipantIdentity.of({ join, identify })
})

export const ParticipantIdentityLayer = Layer.effect(ParticipantIdentity, make)
  .pipe(
    Layer.provide(Mac.layerWebCrypto),
    Layer.provide(Digest.layerWebCrypto),
    Layer.provide(SecureRandom.layerWebCrypto)
  )

const encoder = new TextEncoder()

const CookieClaims = Schema.Struct({
  sub: ParticipantId,
  exp: Schema.Int,
  joinCodeVersion: JoinCodeVersion
})

const isCryptoFailure = (error: Jwt.JwtError) =>
  JoseError.isJoseError(error) && error.reason._tag === "CryptoFailed"
