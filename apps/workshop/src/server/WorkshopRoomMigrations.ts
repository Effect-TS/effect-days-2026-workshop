/**
 * The Workshop room schema, migrated by `effect/sql/Migrator` when the room
 * service starts. Kept in code (not `.sql` files) so the Durable Object bundle
 * needs no file system. Add new migrations with the next number; never edit
 * one that has shipped.
 */
import { Effect } from "effect"
import { SqlClient } from "effect/sql"

export const migrations = {
  "0001_presentations_and_polls": Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    yield* sql`
      CREATE TABLE presentations (
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL
      )
    `
    yield* sql`
      CREATE TABLE polls (
        id INTEGER PRIMARY KEY,
        presentation_id INTEGER NOT NULL REFERENCES presentations (id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        kind TEXT NOT NULL,
        question TEXT NOT NULL,
        status TEXT NOT NULL
      )
    `
    yield* sql`CREATE INDEX polls_by_presentation ON polls (presentation_id, position)`
    yield* sql`
      CREATE TABLE poll_options (
        id INTEGER PRIMARY KEY,
        poll_id INTEGER NOT NULL REFERENCES polls (id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        label TEXT NOT NULL
      )
    `
    yield* sql`CREATE INDEX poll_options_by_poll ON poll_options (poll_id, position)`
  })
}
