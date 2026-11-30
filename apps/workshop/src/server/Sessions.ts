/**
 * Session cookies backed by the `sessions` table (see ADR-0002). Only the
 * SHA-256 hash of a session token is stored; the token itself lives in an
 * `HttpOnly` cookie.
 */
import { Facilitator, type Me, Participant } from "@workshop/domain"
import { Clock, Effect, Option, Schema } from "effect"
import { HttpEffect, HttpServerRequest, HttpServerResponse } from "effect/http"
import { HttpApiError } from "effect/http-api"
import { SqlClient, SqlSchema } from "effect/sql"
import type * as AuthCrypto from "./AuthCrypto.ts"

/** Who a new session signs in as. A Facilitator session never has a Participant id. */
export type SessionOwner =
  | { readonly role: "participant"; readonly participantId: string }
  | { readonly role: "facilitator" }

export const make = (authCrypto: AuthCrypto.AuthCrypto) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient

    const findSession = SqlSchema.findOneOption({
      Request: Schema.String,
      Result: SessionRow,
      execute: (tokenHash) => sql`
        SELECT s.role, s.participant_id, p.display_name
        FROM sessions s
        LEFT JOIN participants p ON p.id = s.participant_id
        WHERE s.token_hash = ${tokenHash}
        LIMIT 1
      `
    })

    /** Resolves the session cookie to the signed-in Participant or Facilitator. */
    const current: Effect.Effect<Me, HttpApiError.Unauthorized, HttpServerRequest.HttpServerRequest> = Effect.gen(
      function* () {
        const token = yield* readSessionToken
        if (Option.isNone(token)) {
          return yield* new HttpApiError.Unauthorized()
        }
        const tokenHash = yield* authCrypto.sha256Hex(token.value)
        const row = yield* findSession(tokenHash).pipe(Effect.orDie)
        if (Option.isNone(row)) {
          return yield* new HttpApiError.Unauthorized()
        }
        return yield* toMe(row.value)
      }
    )

    return {
      /** Inserts a session for `owner` and sets the session cookie on the response. */
      create: (owner: SessionOwner) =>
        Effect.gen(function* () {
          const token = yield* authCrypto.randomSessionToken()
          const tokenHash = yield* authCrypto.sha256Hex(token)
          const now = yield* Clock.currentTimeMillis
          const participantId = owner.role === "participant" ? owner.participantId : null
          yield* sql`
            INSERT INTO sessions (token_hash, role, participant_id, created_at)
            VALUES (${tokenHash}, ${owner.role}, ${participantId}, ${now})
          `.pipe(Effect.orDie)
          yield* setSessionCookie(token)
        }),

      current,

      /** Like `current`, but refuses anyone who isn't signed in with `role`. */
      require: <R extends Me["role"]>(role: R) =>
        Effect.flatMap(current, (me) =>
          me.role === role
            ? Effect.succeed(me as Extract<Me, { readonly role: R }>)
            : Effect.fail(new HttpApiError.Forbidden())
        ),

      /** Deletes the current session, if any, and expires the cookie. */
      end: Effect.gen(function* () {
        const token = yield* readSessionToken
        if (Option.isSome(token)) {
          const tokenHash = yield* authCrypto.sha256Hex(token.value)
          yield* sql`DELETE FROM sessions WHERE token_hash = ${tokenHash}`.pipe(Effect.orDie)
        }
        yield* clearSessionCookie()
      })
    }
  })

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const SESSION_COOKIE = "workshop_session"

const SessionRow = Schema.Struct({
  role: Schema.Literals(["participant", "facilitator"]),
  participant_id: Schema.NullOr(Schema.String),
  display_name: Schema.NullOr(Schema.String)
})

const readSessionToken = Effect.gen(function* () {
  const req = yield* HttpServerRequest.HttpServerRequest
  return Option.fromNullishOr(req.cookies[SESSION_COOKIE])
})

function toMe(row: typeof SessionRow.Type): Effect.Effect<Me, HttpApiError.Unauthorized> {
  if (row.role === "facilitator") {
    return Effect.succeed(new Facilitator({ role: "facilitator" }))
  }
  if (row.participant_id === null || row.display_name === null) {
    return Effect.fail(new HttpApiError.Unauthorized())
  }
  return Effect.succeed(new Participant({ role: "participant", id: row.participant_id, displayName: row.display_name }))
}

function sessionCookieOptions(req: HttpServerRequest.HttpServerRequest) {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: req.headers["x-forwarded-proto"] === "https" || req.url.startsWith("https://")
  } as const
}

function setSessionCookie(token: string) {
  return HttpEffect.appendPreResponseHandler((req, response) =>
    Effect.orDie(
      HttpServerResponse.setCookie(response, SESSION_COOKIE, token, {
        ...sessionCookieOptions(req),
        maxAge: "12 hours"
      })
    )
  )
}

function clearSessionCookie() {
  return HttpEffect.appendPreResponseHandler((req, response) =>
    Effect.orDie(HttpServerResponse.expireCookie(response, SESSION_COOKIE, sessionCookieOptions(req)))
  )
}

export type Sessions = Effect.Success<ReturnType<typeof make>>
