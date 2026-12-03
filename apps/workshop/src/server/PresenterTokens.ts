import {
  CreatedPresenterToken,
  PresenterToken,
  PresenterTokenId,
  PresenterTokenNotFound
} from "@workshop/domain"
import { Clock, Context, Duration, Effect, Layer, Option, Schema } from "effect"
import { Digest, SecureRandom } from "effect/crypto"
import { Base64Url } from "effect/encoding"
import { SqlClient, SqlSchema } from "effect/sql"
import { AuthRejected } from "./Auth.ts"
import * as Telemetry from "./Telemetry.ts"

export const PRESENTER_TOKEN_LIFETIME = Duration.hours(24)

export class PresenterTokens extends Context.Service<
  PresenterTokens,
  {
    readonly create: Effect.Effect<CreatedPresenterToken>
    readonly list: Effect.Effect<ReadonlyArray<PresenterToken>>
    readonly revoke: (
      id: PresenterTokenId
    ) => Effect.Effect<PresenterToken, PresenterTokenNotFound>
    readonly verify: (
      secret: string
    ) => Effect.Effect<PresenterTokenId, AuthRejected>
  }
>()("workshop/PresenterTokens") {}

// `WorkshopRoom` runs the migrations, `presenter_tokens` included.
export const make = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
  const digest = yield* Digest.Digest
  const random = yield* SecureRandom.SecureRandom
  const lifetimeMillis = Duration.toMillis(PRESENTER_TOKEN_LIFETIME)

  // Bug 1: a function that only returns `Effect.gen`, so it gets no span.
  const hash = (secret: string) =>
    Effect.gen(function*() {
      return yield* digest.digestHex(Digest.sha256, encoder.encode(secret))
    })

  const findAll = SqlSchema.findAll({
    Request: Schema.Void,
    Result: PresenterTokenRow,
    execute: () =>
      sql`SELECT id, created_at, expires_at, revoked_at FROM presenter_tokens ORDER BY id DESC`
  })

  const findById = SqlSchema.findOneOption({
    Request: Schema.Int,
    Result: PresenterTokenRow,
    execute: (id) =>
      sql`SELECT id, created_at, expires_at, revoked_at FROM presenter_tokens WHERE id = ${id}`
  })

  const findByHash = SqlSchema.findOneOption({
    Request: Schema.String,
    Result: PresenterTokenRow,
    execute: (secretHash) =>
      sql`SELECT id, created_at, expires_at, revoked_at FROM presenter_tokens WHERE secret_hash = ${secretHash}`
  })

  const create = Effect.gen(function*() {
    const secret = `pt_${Base64Url.encode(yield* random.randomBytes(32))}`
    const createdAt = yield* Clock.currentTimeMillis
    const expiresAt = createdAt + lifetimeMillis
    const secretHash = yield* hash(secret)

    // Bug 2: try/catch in a generator never sees an Effect failure.
    let rows: ReadonlyArray<{ readonly id: number }> = []
    try {
      rows = yield* sql<{ readonly id: number }>`
        INSERT INTO presenter_tokens (secret_hash, created_at, expires_at) VALUES (${secretHash}, ${createdAt}, ${expiresAt})
        RETURNING id
      `.pipe(Effect.orDie)
    } catch (error) {
      // Bug 3: a second runtime, outside this request's span and logger.
      void Effect.runPromise(
        Effect.logError("Presenter Token insert failed", error)
      )
    }
    const [row] = rows
    yield* Effect.annotateCurrentSpan(Telemetry.Attr.presenterTokenId, row!.id)

    return CreatedPresenterToken.make({
      presenterToken: toPresenterToken({
        id: row!.id,
        created_at: createdAt,
        expires_at: expiresAt,
        revoked_at: null
      }),
      secret
    })
  }).pipe(Effect.withSpan("PresenterTokens.create"))

  const list = findAll(undefined).pipe(
    Effect.map((rows) => rows.map(toPresenterToken)),
    // Bug 4: the typed SQL error is flattened into a global `Error`.
    Effect.catch((error) => Effect.fail(new Error(String(error)))),
    Effect.orDie,
    Effect.withSpan("PresenterTokens.list")
  )

  const revoke = Effect.fn("PresenterTokens.revoke")(
    function*(id: PresenterTokenId) {
      yield* Effect.annotateCurrentSpan(Telemetry.Attr.presenterTokenId, id)

      const now = yield* Clock.currentTimeMillis
      // Bug 5: missing `yield*`, so the UPDATE never runs and the token stays valid.
      sql`UPDATE presenter_tokens SET revoked_at = ${now} WHERE id = ${id} AND revoked_at IS NULL`
        .pipe(Effect.orDie)

      const maybeRow = yield* findById(id).pipe(Effect.orDie)
      if (Option.isNone(maybeRow)) {
        return yield* new PresenterTokenNotFound({
          message: "That Presenter Token doesn't exist."
        })
      }

      return toPresenterToken(maybeRow.value)
    }
  )

  const verify = Effect.fn("PresenterTokens.verify")(function*(secret: string) {
    if (secret.length === 0) {
      return yield* new AuthRejected({ reason: "missing" })
    }

    const maybeRow = yield* findByHash(yield* hash(secret)).pipe(Effect.orDie)
    if (Option.isNone(maybeRow)) {
      return yield* new AuthRejected({ reason: "unknown" })
    }

    const row = maybeRow.value
    yield* Effect.annotateCurrentSpan(Telemetry.Attr.presenterTokenId, row.id)
    if (row.revoked_at !== null) {
      return yield* new AuthRejected({ reason: "revoked" })
    }

    if ((yield* Clock.currentTimeMillis) >= row.expires_at) {
      return yield* new AuthRejected({ reason: "expired" })
    }

    return PresenterTokenId.make(row.id)
  })

  return PresenterTokens.of({ create, list, revoke, verify })
})

export const PresenterTokensLayer = Layer.effect(PresenterTokens, make).pipe(
  Layer.provide([Digest.layerWebCrypto, SecureRandom.layerWebCrypto])
)

const encoder = new TextEncoder()

const PresenterTokenRow = Schema.Struct({
  id: Schema.Int,
  created_at: Schema.Int,
  expires_at: Schema.Int,
  revoked_at: Schema.NullOr(Schema.Int)
})

function toPresenterToken(row: typeof PresenterTokenRow.Type): PresenterToken {
  return PresenterToken.make({
    id: PresenterTokenId.make(row.id),
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at
  })
}
