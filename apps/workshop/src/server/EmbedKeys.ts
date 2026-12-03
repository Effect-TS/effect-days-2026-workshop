/**
 * Embed Keys (ADR 0005): revocable secrets that let an Embed activate or
 * close its Poll. Only a SHA-256 hash of each secret is stored; the plain
 * secret is returned once, at creation. A key expires 24 hours after it was
 * created, checked with the Effect clock.
 *
 * It keeps its own table and migrations (in a separate migrations table) on
 * the same `SqlClient` as the Workshop room service.
 */
import {
  CreatedEmbedKey,
  EmbedKey,
  EmbedKeyId,
  EmbedKeyNotFound
} from "@workshop/domain"
import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Result,
  Schema
} from "effect"
import { Digest, SecureRandom } from "effect/crypto"
import { Base64Url } from "effect/encoding"
import { Migrator, SqlClient, SqlSchema } from "effect/sql"
import type * as Auth from "./Auth.ts"
import * as Telemetry from "./Telemetry.ts"

export const EMBED_KEY_LIFETIME = Duration.hours(24)

export class EmbedKeys extends Context.Service<
  EmbedKeys,
  {
    /** Creates a key that lasts {@link EMBED_KEY_LIFETIME}. The plain secret is only in this result. */
    readonly create: Effect.Effect<CreatedEmbedKey>
    /** Every key, newest first, including expired and revoked ones. */
    readonly list: Effect.Effect<ReadonlyArray<EmbedKey>>
    /** Stops a key working at once. Revoking a revoked key changes nothing. */
    readonly revoke: (
      id: EmbedKeyId
    ) => Effect.Effect<EmbedKey, EmbedKeyNotFound>
    /**
     * The key's id if `secret` is a key that exists, hasn't expired and
     * hasn't been revoked; otherwise why not (`missing`, `unknown`,
     * `expired` or `revoked`).
     */
    readonly verify: (
      secret: string
    ) => Effect.Effect<Result.Result<EmbedKeyId, Auth.AuthReason>>
  }
>()("workshop/EmbedKeys") {}

export const make = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
  const digest = yield* Digest.Digest
  const random = yield* SecureRandom.SecureRandom
  const lifetimeMillis = Duration.toMillis(EMBED_KEY_LIFETIME)

  yield* Migrator.make({})({
    loader: Migrator.fromRecord(migrations),
    table: "embed_key_migrations"
  }).pipe(
    Effect.orDie
  )

  const hash = (secret: string) =>
    digest.digestHex(Digest.sha256, encoder.encode(secret))

  const findAll = SqlSchema.findAll({
    Request: Schema.Void,
    Result: EmbedKeyRow,
    execute: () =>
      sql`SELECT id, created_at, expires_at, revoked_at FROM embed_keys ORDER BY id DESC`
  })

  const findById = SqlSchema.findOneOption({
    Request: Schema.Int,
    Result: EmbedKeyRow,
    execute: (id) =>
      sql`SELECT id, created_at, expires_at, revoked_at FROM embed_keys WHERE id = ${id}`
  })

  const findByHash = SqlSchema.findOneOption({
    Request: Schema.String,
    Result: EmbedKeyRow,
    execute: (secretHash) =>
      sql`SELECT id, created_at, expires_at, revoked_at FROM embed_keys WHERE secret_hash = ${secretHash}`
  })

  const create = Effect.gen(function*() {
    const secret = `ek_${Base64Url.encode(yield* random.randomBytes(32))}`
    const createdAt = yield* Clock.currentTimeMillis
    const expiresAt = createdAt + lifetimeMillis
    const secretHash = yield* hash(secret)

    const [row] = yield* sql<{ readonly id: number }>`
      INSERT INTO embed_keys (secret_hash, created_at, expires_at) VALUES (${secretHash}, ${createdAt}, ${expiresAt})
      RETURNING id
    `.pipe(Effect.orDie)
    yield* Effect.annotateCurrentSpan(Telemetry.Attr.embedKeyId, row!.id)

    return CreatedEmbedKey.make({
      embedKey: toEmbedKey({
        id: row!.id,
        created_at: createdAt,
        expires_at: expiresAt,
        revoked_at: null
      }),
      secret
    })
  }).pipe(Effect.withSpan("EmbedKeys.create"))

  const list = findAll(undefined).pipe(
    Effect.map((rows) => rows.map(toEmbedKey)),
    Effect.orDie,
    Effect.withSpan("EmbedKeys.list")
  )

  const revoke = Effect.fn("EmbedKeys.revoke")(function*(id: EmbedKeyId) {
    yield* Effect.annotateCurrentSpan(Telemetry.Attr.embedKeyId, id)

    const now = yield* Clock.currentTimeMillis
    yield* sql`UPDATE embed_keys SET revoked_at = ${now} WHERE id = ${id} AND revoked_at IS NULL`
      .pipe(Effect.orDie)

    const maybeRow = yield* findById(id).pipe(Effect.orDie)
    if (Option.isNone(maybeRow)) {
      return yield* new EmbedKeyNotFound({
        message: "That Embed Key doesn't exist."
      })
    }

    return toEmbedKey(maybeRow.value)
  })

  const verify = Effect.fn("EmbedKeys.verify")(function*(secret: string) {
    if (secret.length === 0) {
      return Result.fail<Auth.AuthReason>("missing")
    }

    const maybeRow = yield* findByHash(yield* hash(secret)).pipe(Effect.orDie)
    if (Option.isNone(maybeRow)) {
      return Result.fail<Auth.AuthReason>("unknown")
    }

    const row = maybeRow.value
    yield* Effect.annotateCurrentSpan(Telemetry.Attr.embedKeyId, row.id)
    if (row.revoked_at !== null) {
      return Result.fail<Auth.AuthReason>("revoked")
    }

    if ((yield* Clock.currentTimeMillis) >= row.expires_at) {
      return Result.fail<Auth.AuthReason>("expired")
    }

    return Result.succeed(EmbedKeyId.make(row.id))
  })

  return EmbedKeys.of({ create, list, revoke, verify })
})

export const EmbedKeysLayer = Layer.effect(EmbedKeys, make).pipe(
  Layer.provide([Digest.layerWebCrypto, SecureRandom.layerWebCrypto])
)

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const encoder = new TextEncoder()

const migrations = {
  "0001_embed_keys": Effect.gen(function*() {
    const sql = yield* SqlClient.SqlClient
    yield* sql`
      CREATE TABLE embed_keys (
        id INTEGER PRIMARY KEY,
        secret_hash TEXT NOT NULL UNIQUE,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        revoked_at INTEGER
      )
    `
  })
}

const EmbedKeyRow = Schema.Struct({
  id: Schema.Int,
  created_at: Schema.Int,
  expires_at: Schema.Int,
  revoked_at: Schema.NullOr(Schema.Int)
})

function toEmbedKey(row: typeof EmbedKeyRow.Type): EmbedKey {
  return EmbedKey.make({
    id: EmbedKeyId.make(row.id),
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at
  })
}
