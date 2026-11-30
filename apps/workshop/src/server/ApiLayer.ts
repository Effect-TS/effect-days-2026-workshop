/**
 * The server side of the HTTP API. It only needs a `SqlClient`, so the same
 * Layer runs on D1 in the Worker and on SQLite in the tests.
 *
 * D1 has no transactions: never use `sql.withTransaction` here.
 */
import {
  Api,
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
import { HttpApiBuilder } from "effect/http-api"
import { SqlClient, SqlSchema } from "effect/sql"
import * as AuthCrypto from "./AuthCrypto.ts"
import * as Sessions from "./Sessions.ts"
import { WorkshopConfig } from "./WorkshopConfig.ts"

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
    const authCrypto = yield* AuthCrypto.make
    const sessions = yield* Sessions.make(authCrypto)
    const isRegistrationOpen = makeIsRegistrationOpen(sql)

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
          if (!(yield* isRegistrationOpen)) {
            return yield* new RegistrationClosed({
              message: "Registration is closed. Ask a Facilitator if you still need to join."
            })
          }

          const codeMatches = yield* authCrypto.constantTimeEqual(payload.joinCode.trim(), config.joinCode)
          if (!codeMatches) {
            return yield* new InvalidJoinCode({
              message: "That Join Code isn't valid. Ask a Facilitator for the link."
            })
          }

          const displayName = yield* validateDisplayName(payload.displayName)
          const id = yield* authCrypto.uuidV4()
          const now = yield* Clock.currentTimeMillis

          yield* sql`
            INSERT INTO participants (id, display_name, created_at)
            VALUES (${id}, ${displayName}, ${now})
          `.pipe(Effect.orDie)

          yield* sessions.create({ role: "participant", participantId: id })

          return new Participant({ role: "participant", id, displayName })
        }),

      createTransferCode: () =>
        Effect.gen(function* () {
          const participant = yield* sessions.require("participant")
          const code = yield* authCrypto.generateTransferCode()
          const codeHash = yield* authCrypto.sha256Hex(AuthCrypto.normalizeTransferCode(code))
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
          const normalized = AuthCrypto.normalizeTransferCode(payload.code)
          if (normalized.length === 0) {
            return yield* new InvalidTransferCode({
              message: "Enter a Transfer Code to sign in."
            })
          }

          const codeHash = yield* authCrypto.sha256Hex(normalized)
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

          yield* sessions.create({ role: "participant", participantId: participantRow.value.id })

          return new Participant({
            role: "participant",
            id: participantRow.value.id,
            displayName: participantRow.value.display_name
          })
        }),

      facilitatorSignIn: ({ payload }) =>
        Effect.gen(function* () {
          const secretMatches = yield* authCrypto.constantTimeEqual(
            payload.secret,
            Redacted.value(config.facilitatorSecret)
          )
          if (!secretMatches) {
            return yield* new InvalidFacilitatorSecret({
              message: "Invalid Facilitator Secret."
            })
          }

          yield* sessions.create({ role: "facilitator" })

          return new Facilitator({ role: "facilitator" })
        }),

      me: () => sessions.current,

      updateDisplayName: ({ payload }) =>
        Effect.gen(function* () {
          const participant = yield* sessions.require("participant")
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

      signOut: () => sessions.end
    })
  })
)

const RegistrationApiLayer = HttpApiBuilder.group(
  Api,
  "registration",
  Effect.fn(function* (handlers) {
    const sql = yield* SqlClient.SqlClient
    const config = yield* WorkshopConfig
    const sessions = yield* Sessions.make(yield* AuthCrypto.make)
    const isRegistrationOpen = makeIsRegistrationOpen(sql)

    const countParticipants = SqlSchema.findOne({
      Request: Schema.Void,
      Result: CountRow,
      execute: () => sql`SELECT COUNT(*) AS count FROM participants`
    })

    const readStatus = Effect.gen(function* () {
      const [isOpen, count] = yield* Effect.all([isRegistrationOpen, countParticipants(undefined).pipe(Effect.orDie)])
      return new RegistrationStatus({
        isOpen,
        participantCount: count.count,
        joinCode: config.joinCode
      })
    })

    return handlers.handleAll({
      status: () =>
        Effect.gen(function* () {
          yield* sessions.require("facilitator")
          return yield* readStatus
        }),

      setOpen: ({ payload }) =>
        Effect.gen(function* () {
          yield* sessions.require("facilitator")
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

/** Reads Open/Closed Registration. The `registration_open` column stores it as 1 or 0. */
function makeIsRegistrationOpen(sql: SqlClient.SqlClient): Effect.Effect<boolean> {
  const findRegistrationRow = SqlSchema.findOne({
    Request: Schema.Void,
    Result: RegistrationRow,
    execute: () => sql`SELECT registration_open FROM workshop WHERE id = 1`
  })
  return findRegistrationRow(undefined).pipe(
    Effect.map((row) => row.registration_open === 1),
    Effect.orDie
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
