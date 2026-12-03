import { Effect, Option, Result } from "effect"
import { Digest } from "effect/crypto"
import * as Telemetry from "./Telemetry.ts"

export type AuthGate = "participant" | "facilitator" | "presenterToken"

export type AuthReason =
  | "missing"
  | "malformed"
  | "invalid"
  | "expired"
  | "unknown"
  | "revoked"
  | "checkFailed"
  // Found by the room service after the gate has passed the cookie.
  | "joinCodeChanged"

export const authenticate = <S, E, R>(
  gate: AuthGate,
  check: Effect.Effect<Result.Result<S, AuthReason>, E, R>
): Effect.Effect<Option.Option<S>, never, R> =>
  Effect.gen(function*() {
    const result = yield* check
    if (Result.isSuccess(result)) {
      yield* Effect.annotateCurrentSpan(Telemetry.Attr.authResult, "ok")

      return Option.some(result.success)
    }

    yield* rejected(gate, result.failure)

    return Option.none<S>()
  }).pipe(
    Effect.tapError((cause) =>
      Effect.logError("Authentication could not be checked", cause).pipe(
        Effect.annotateLogs({
          [Telemetry.Attr.authGate]: gate,
          [Telemetry.Attr.authReason]: "checkFailed"
        })
      )
    ),
    Effect.withSpan(`Auth.${gate}`, {
      attributes: { [Telemetry.Attr.authGate]: gate }
    }),
    Effect.catch(() =>
      Effect.as(
        Telemetry.count(Telemetry.authFailures, {
          gate,
          reason: "checkFailed"
        }),
        Option.none()
      )
    )
  )

export const facilitatorId = (
  email: string
): Effect.Effect<string, never, Digest.Digest> =>
  Effect.flatMap(
    Digest.Digest,
    (digest) =>
      Effect.map(
        digest.digestHex(
          Digest.sha256,
          encoder.encode(email.trim().toLowerCase())
        ),
        (hex) => hex.slice(0, 12)
      )
  )

const encoder = new TextEncoder()

export const rejected = Effect.fnUntraced(
  function*(gate: AuthGate, reason: AuthReason) {
    yield* Effect.annotateCurrentSpan({
      [Telemetry.Attr.authResult]: "rejected",
      [Telemetry.Attr.authReason]: reason
    })
    yield* Telemetry.count(Telemetry.authFailures, { gate, reason })
    yield* Effect.logWarning("Authentication rejected").pipe(
      Effect.annotateLogs({
        [Telemetry.Attr.authGate]: gate,
        [Telemetry.Attr.authReason]: reason
      })
    )
  }
)
