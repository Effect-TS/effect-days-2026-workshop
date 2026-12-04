import { Effect, Match, Option, Schema } from "effect"
import { Digest } from "effect/crypto"
import { HttpApiError } from "effect/http-api"
import { JoseError, type Jwt } from "effect/jose"
import * as Telemetry from "./Telemetry.ts"

export type AuthGate = "participant" | "facilitator" | "presenterToken"

export const AuthReason = Schema.Literals([
  "missing",
  "malformed",
  "invalid",
  "expired",
  "unknown",
  "revoked",
  "checkFailed",
  // Found by the room service after the gate has passed the cookie.
  "joinCodeChanged"
])
export type AuthReason = typeof AuthReason.Type

/**
 * An expected rejection, such as a missing or expired credential. Any other
 * failure of an identity check means it couldn't be checked (`checkFailed`).
 * Declared with a schema so it can cross Durable Object RPC.
 */
export class AuthRejected extends Schema.TaggedError<
  AuthRejected,
  { readonly brand: unique symbol }
>()("AuthRejected", { reason: AuthReason }) {}

const isAuthRejected = Schema.is(AuthRejected)

/** Every rejection, expected or not, answers the same `Unauthorized`. */
export const authenticate = <S, E, R>(
  gate: AuthGate,
  check: Effect.Effect<S, AuthRejected | E, R>
): Effect.Effect<S, HttpApiError.Unauthorized, R> =>
  check.pipe(
    Effect.tap(() =>
      Effect.annotateCurrentSpan(Telemetry.Attr.authResult, "ok")
    ),
    // Fail only after the span ends, so a rejection leaves it ok: only a check
    // that couldn't run marks it as an error.
    Effect.asSome,
    Effect.catchIf(
      isAuthRejected,
      (error) => Effect.as(rejected(gate, error.reason), Option.none<S>())
    ),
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
        Option.none<S>()
      )
    ),
    Effect.flatMap(
      Option.match({
        onNone: () => Effect.fail(new HttpApiError.Unauthorized()),
        onSome: Effect.succeed
      })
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

/** For telemetry only: every reason answers the same `Unauthorized`. */
export function joseRejectionReason(error: Jwt.JwtError): AuthReason {
  if (!JoseError.isJoseError(error)) {
    return "invalid"
  }

  return Match.value(error.reason).pipe(
    Match.withReturnType<AuthReason>(),
    Match.tag("InvalidToken", () => "malformed"),
    Match.tag("KeyNotFound", () => "unknown"),
    Match.tag(
      "ClaimValidationFailed",
      (reason) => (reason.reason === "expired" ? "expired" : "invalid")
    ),
    Match.orElse(() => "invalid")
  )
}
