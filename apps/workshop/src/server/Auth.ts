/**
 * The three auth gates (Participant cookie, Facilitator identity, Embed Key)
 * share one way of checking a request and recording the result. Each gate's
 * own module decides who the caller is; {@link authenticate} traces, counts
 * and logs the outcome.
 */
import { Effect, Option, Result } from "effect"
import { Digest } from "effect/crypto"
import * as Telemetry from "./Telemetry.ts"

/** The three auth gates: Participant cookie, Facilitator identity, Embed Key. */
export type AuthGate = "participant" | "facilitator" | "embedKey"

/**
 * Why an auth gate turned a request away. `unavailable` is a fault (the Access
 * key set), not a bad credential. `joinCodeChanged` is a Participant cookie
 * for an earlier Join Code, found after the gate by the room service.
 */
export type AuthReason =
  | "missing"
  | "malformed"
  | "invalid"
  | "expired"
  | "unknown"
  | "revoked"
  | "unavailable"
  | "joinCodeChanged"

/**
 * Runs an auth gate's check in an `Auth.<gate>` span. A rejection records
 * `workshop.auth.result/reason`, counts `workshop.auth.failures` and logs a
 * Warning, and comes back as none. A failure of the check itself (the Access
 * key set can't be fetched) is a fault: the span fails, an Error is logged,
 * and the request is still turned away.
 */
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
          [Telemetry.Attr.authReason]: "unavailable"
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
          reason: "unavailable"
        }),
        Option.none()
      )
    )
  )

/** A short, stable, non-reversible id for a Facilitator: the first 12 hex digits of the email's SHA-256. */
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

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const encoder = new TextEncoder()

/** Records a rejected request: on the current span, in `workshop.auth.failures` and as a Warning log. */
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
