/**
 * The server side of the HTTP API. It only needs a `SqlClient`, so the same
 * Layer runs on D1 in the Worker and on SQLite in the tests.
 *
 * D1 has no transactions: never use `sql.withTransaction` here.
 */
import {
  Api,
  type CurrentUser,
  Facilitator,
  InvalidDisplayName,
  InvalidFacilitatorSecret,
  InvalidJoinCode,
  InvalidTransferCode,
  MAX_DISPLAY_NAME_LENGTH,
  Participant,
  RegistrationClosed,
  RegistrationStatus,
  TransferCode,
  Workshop
} from "@workshop/domain"
import { Clock, Effect, Layer, Option, Redacted, Schema } from "effect"
import { Digest, SecureRandom } from "effect/crypto"
import { HttpEffect, HttpServerRequest, HttpServerResponse } from "effect/http"
import { HttpApiBuilder, HttpApiError } from "effect/http-api"
import { SqlClient, SqlSchema } from "effect/sql"
import * as Crypto from "./Crypto.ts"
import { WorkshopConfig } from "./WorkshopConfig.ts"

const SESSION_COOKIE = "workshop_session"
const TRANSFER_CODE_TTL_MS = 5 * 60 * 1000

const WorkshopApiLayer = HttpApiBuilder.group(
  Api,
  "workshop",
  Effect.fn(function* (handlers) {
    const sql = yield* SqlClient.SqlClient

    const findWorkshop = SqlSchema.findOne({
      Request: Schema.Void,
      Result: Workshop,
      execute: () => sql`SELECT name FROM workshop LIMIT 1`
    })

    return handlers.handleAll({
      get: () => findWorkshop(undefined).pipe(Effect.orDie)
    })
  })
)

const AuthApiLayer = HttpApiBuilder.group(
  Api,
  "auth",
  Effect.fn(function* (handlers) {
    const sql = yield* SqlClient.SqlClient
    const config = yield* WorkshopConfig
    const crypto = yield* Crypto.make

    const findRegistrationOpen = SqlSchema.findOne({
      Request: Schema.Void,
      Result: RegistrationRow,
      execute: () => sql`SELECT registration_open FROM workshop WHERE id = 1`
    })

    const findParticipantById = SqlSchema.findOneOption({
      Request: Schema.String,
      Result: ParticipantRow,
      execute: (id) => sql`SELECT id, display_name FROM participants WHERE id = ${id} LIMIT 1`
    })

    const redeemTransferCodeRow = SqlSchema.findOneOption({
      Request: Schema.Struct({ codeHash: Schema.String, now: Schema.Number }),
      Result: RedeemedTransferRow,
      execute: ({ codeHash, now }) => sql`
        UPDATE transfer_codes
        SET used_at = ${now}
        WHERE code_hash = ${codeHash} AND used_at IS NULL AND expires_at > ${now}
        RETURNING participant_id
      `
    })

    return handlers.handleAll({
      register: ({ payload }) =>
        Effect.gen(function* () {
          const workshop = yield* findRegistrationOpen(undefined).pipe(Effect.orDie)
          if (workshop.registration_open !== 1) {
            return yield* new RegistrationClosed({
              message: "Registration is closed. Ask a Facilitator if you still need to join."
            })
          }

          const codeMatches = yield* crypto.constantTimeEqual(payload.joinCode.trim(), config.joinCode)
          if (!codeMatches) {
            return yield* new InvalidJoinCode({
              message: "That Join Code isn't valid. Ask a Facilitator for the link."
            })
          }

          const displayName = yield* validateDisplayName(payload.displayName)
          const id = yield* crypto.uuidV4()
          const now = yield* Clock.currentTimeMillis

          yield* sql`
            INSERT INTO participants (id, display_name, created_at)
            VALUES (${id}, ${displayName}, ${now})
          `.pipe(Effect.orDie)

          yield* createSession(sql, crypto, "participant", id)

          return new Participant({ role: "participant", id, displayName })
        }),

      createTransferCode: () =>
        Effect.gen(function* () {
          const participant = yield* requireParticipant(sql, crypto)
          const code = yield* crypto.generateTransferCode()
          const codeHash = yield* crypto.sha256Hex(Crypto.normalizeTransferCode(code))
          const now = yield* Clock.currentTimeMillis
          const expiresAt = now + TRANSFER_CODE_TTL_MS

          yield* sql`
            INSERT INTO transfer_codes (code_hash, participant_id, expires_at)
            VALUES (${codeHash}, ${participant.id}, ${expiresAt})
          `.pipe(Effect.orDie)

          return new TransferCode({ code, expiresAt })
        }),

      redeemTransferCode: ({ payload }) =>
        Effect.gen(function* () {
          const normalized = Crypto.normalizeTransferCode(payload.code)
          if (normalized.length === 0) {
            return yield* new InvalidTransferCode({
              message: "Enter a Transfer Code to sign in."
            })
          }

          const codeHash = yield* crypto.sha256Hex(normalized)
          const now = yield* Clock.currentTimeMillis
          const redeemed = yield* redeemTransferCodeRow({ codeHash, now }).pipe(Effect.orDie)

          if (Option.isNone(redeemed)) {
            return yield* new InvalidTransferCode({
              message: "That Transfer Code is invalid, expired, or already used."
            })
          }

          const participantRow = yield* findParticipantById(redeemed.value.participant_id).pipe(Effect.orDie)
          if (Option.isNone(participantRow)) {
            return yield* new InvalidTransferCode({
              message: "That Transfer Code is no longer valid."
            })
          }

          yield* createSession(sql, crypto, "participant", participantRow.value.id)

          return new Participant({
            role: "participant",
            id: participantRow.value.id,
            displayName: participantRow.value.display_name
          })
        }),

      facilitatorSignIn: ({ payload }) =>
        Effect.gen(function* () {
          const secretMatches = yield* crypto.constantTimeEqual(
            payload.secret,
            Redacted.value(config.facilitatorSecret)
          )
          if (!secretMatches) {
            return yield* new InvalidFacilitatorSecret({
              message: "Invalid Facilitator Secret."
            })
          }

          yield* createSession(sql, crypto, "facilitator", null)

          return new Facilitator({ role: "facilitator" })
        }),

      me: () => readSession(sql, crypto),

      updateDisplayName: ({ payload }) =>
        Effect.gen(function* () {
          const participant = yield* requireParticipant(sql, crypto)
          const displayName = yield* validateDisplayName(payload.displayName)

          yield* sql`
            UPDATE participants
            SET display_name = ${displayName}
            WHERE id = ${participant.id}
          `.pipe(Effect.orDie)

          return new Participant({
            role: "participant",
            id: participant.id,
            displayName
          })
        }),

      signOut: () =>
        Effect.gen(function* () {
          const req = yield* HttpServerRequest.HttpServerRequest
          const token = req.cookies[SESSION_COOKIE]
          if (token) {
            const tokenHash = yield* crypto.sha256Hex(token)
            yield* sql`DELETE FROM sessions WHERE token_hash = ${tokenHash}`.pipe(Effect.orDie)
          }
          yield* clearSessionCookie()
        })
    })
  })
)

const RegistrationApiLayer = HttpApiBuilder.group(
  Api,
  "registration",
  Effect.fn(function* (handlers) {
    const sql = yield* SqlClient.SqlClient
    const config = yield* WorkshopConfig
    const crypto = yield* Crypto.make

    const findRegistrationOpen = SqlSchema.findOne({
      Request: Schema.Void,
      Result: RegistrationRow,
      execute: () => sql`SELECT registration_open FROM workshop WHERE id = 1`
    })

    const countParticipants = SqlSchema.findOne({
      Request: Schema.Void,
      Result: CountRow,
      execute: () => sql`SELECT COUNT(*) AS count FROM participants`
    })

    const readStatus = Effect.gen(function* () {
      const [workshop, count] = yield* Effect.all([
        findRegistrationOpen(undefined).pipe(Effect.orDie),
        countParticipants(undefined).pipe(Effect.orDie)
      ])
      return new RegistrationStatus({
        isOpen: workshop.registration_open === 1,
        participantCount: count.count,
        joinCode: config.joinCode
      })
    })

    return handlers.handleAll({
      status: () =>
        Effect.gen(function* () {
          yield* requireFacilitator(sql, crypto)
          return yield* readStatus
        }),

      setOpen: ({ payload }) =>
        Effect.gen(function* () {
          yield* requireFacilitator(sql, crypto)
          const value = payload.isOpen ? 1 : 0
          yield* sql`UPDATE workshop SET registration_open = ${value} WHERE id = 1`.pipe(Effect.orDie)
          return yield* readStatus
        })
    })
  })
)

export const ApiLayer = HttpApiBuilder.layer(Api).pipe(
  Layer.provide(WorkshopApiLayer),
  Layer.provide(AuthApiLayer),
  Layer.provide(RegistrationApiLayer),
  Layer.provide(Digest.layerWebCrypto),
  Layer.provide(SecureRandom.layerWebCrypto)
)

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const SessionRow = Schema.Struct({
  role: Schema.Literals(["participant", "facilitator"]),
  participant_id: Schema.NullOr(Schema.String),
  display_name: Schema.NullOr(Schema.String)
})

const RegistrationRow = Schema.Struct({
  registration_open: Schema.Number
})

const CountRow = Schema.Struct({
  count: Schema.Number
})

const ParticipantRow = Schema.Struct({
  id: Schema.String,
  display_name: Schema.String
})

const RedeemedTransferRow = Schema.Struct({
  participant_id: Schema.String
})

function isHttpsRequest(req: HttpServerRequest.HttpServerRequest): boolean {
  return req.headers["x-forwarded-proto"] === "https" || req.url.startsWith("https://")
}

function setSessionCookie(token: string) {
  return HttpEffect.appendPreResponseHandler((req, response) =>
    Effect.orDie(
      HttpServerResponse.setCookie(response, SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: isHttpsRequest(req),
        maxAge: "12 hours"
      })
    )
  )
}

function clearSessionCookie() {
  return HttpEffect.appendPreResponseHandler((req, response) =>
    Effect.orDie(
      HttpServerResponse.expireCookie(response, SESSION_COOKIE, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: isHttpsRequest(req)
      })
    )
  )
}

function validateDisplayName(raw: string): Effect.Effect<string, InvalidDisplayName> {
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    return Effect.fail(new InvalidDisplayName({ message: "Display Name cannot be blank." }))
  }
  if (trimmed.length > MAX_DISPLAY_NAME_LENGTH) {
    return Effect.fail(
      new InvalidDisplayName({
        message: `Display Name must be ${MAX_DISPLAY_NAME_LENGTH} characters or fewer.`
      })
    )
  }
  return Effect.succeed(trimmed)
}

function readSession(sql: SqlClient.SqlClient, crypto: Crypto.CryptoHelpers) {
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

  return Effect.gen(function* () {
    const req = yield* HttpServerRequest.HttpServerRequest
    const token = req.cookies[SESSION_COOKIE]
    if (!token) {
      return yield* new HttpApiError.Unauthorized()
    }
    const tokenHash = yield* crypto.sha256Hex(token)
    const row = yield* findSession(tokenHash).pipe(Effect.orDie)
    if (Option.isNone(row)) {
      return yield* new HttpApiError.Unauthorized()
    }
    if (row.value.role === "facilitator") {
      return new Facilitator({ role: "facilitator" }) as CurrentUser
    }
    if (row.value.participant_id === null || row.value.display_name === null) {
      return yield* new HttpApiError.Unauthorized()
    }
    return new Participant({
      role: "participant",
      id: row.value.participant_id,
      displayName: row.value.display_name
    }) as CurrentUser
  })
}

function requireParticipant(sql: SqlClient.SqlClient, crypto: Crypto.CryptoHelpers) {
  return Effect.gen(function* () {
    const user = yield* readSession(sql, crypto)
    if (user.role !== "participant") {
      return yield* new HttpApiError.Forbidden()
    }
    return user
  })
}

function requireFacilitator(sql: SqlClient.SqlClient, crypto: Crypto.CryptoHelpers) {
  return Effect.gen(function* () {
    const user = yield* readSession(sql, crypto)
    if (user.role !== "facilitator") {
      return yield* new HttpApiError.Forbidden()
    }
    return user
  })
}

function createSession(
  sql: SqlClient.SqlClient,
  crypto: Crypto.CryptoHelpers,
  role: "participant" | "facilitator",
  participantId: string | null
) {
  return Effect.gen(function* () {
    const token = yield* crypto.randomTokenHex(32)
    const tokenHash = yield* crypto.sha256Hex(token)
    const now = yield* Clock.currentTimeMillis
    yield* sql`
      INSERT INTO sessions (token_hash, role, participant_id, created_at)
      VALUES (${tokenHash}, ${role}, ${participantId}, ${now})
    `.pipe(Effect.orDie)
    yield* setSessionCookie(token)
  })
}
