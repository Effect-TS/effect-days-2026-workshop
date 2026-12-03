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
  }),
  "0002_live_polls_and_responses": Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    // Goes up with every change to a Poll's status or Responses.
    yield* sql`ALTER TABLE polls ADD COLUMN revision INTEGER NOT NULL DEFAULT 0`
    yield* sql`CREATE UNIQUE INDEX polls_one_active ON polls (status) WHERE status = 'active'`
    // One Response per Participant per Poll: `option_id` for Multiple Choice, `text` for Word Cloud.
    yield* sql`
      CREATE TABLE responses (
        poll_id INTEGER NOT NULL REFERENCES polls (id) ON DELETE CASCADE,
        participant_id TEXT NOT NULL,
        option_id INTEGER REFERENCES poll_options (id) ON DELETE CASCADE,
        text TEXT,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (poll_id, participant_id)
      )
    `
  }),
  "0003_workshop_revision": Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    // One counter for the whole Workshop. Every change takes the next value,
    // and a changed Poll's revision is set to it, so revisions only go up.
    yield* sql`
      CREATE TABLE workshop_revision (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        revision INTEGER NOT NULL
      )
    `
    yield* sql`INSERT INTO workshop_revision (id, revision) SELECT 1, COALESCE(MAX(revision), 0) FROM polls`
  }),
  "0004_hidden_results": Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    yield* sql`ALTER TABLE polls ADD COLUMN hidden_results INTEGER NOT NULL DEFAULT 0`
    yield* sql`ALTER TABLE polls ADD COLUMN results_revealed INTEGER NOT NULL DEFAULT 0`
  }),
  "0005_hidden_entries": Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    // Word Cloud entries a Facilitator hid, by normalised text, per Poll.
    yield* sql`
      CREATE TABLE hidden_entries (
        poll_id INTEGER NOT NULL REFERENCES polls (id) ON DELETE CASCADE,
        text TEXT NOT NULL,
        PRIMARY KEY (poll_id, text)
      )
    `
  }),
  "0006_removed_participants": Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    // Participants a Facilitator removed. Their cookies stay valid until they
    // expire, so Responses are checked against this table instead.
    yield* sql`
      CREATE TABLE removed_participants (
        participant_id TEXT PRIMARY KEY,
        removed_at INTEGER NOT NULL
      )
    `
  }),
  "0007_join_code": Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    // The one Join Code. `version` goes up each time a Facilitator changes it;
    // Participant cookies carry the version they joined with. The room service
    // inserts the starting code (`JOIN_CODE`) when the row is missing.
    yield* sql`
      CREATE TABLE join_code (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        code TEXT NOT NULL,
        version INTEGER NOT NULL
      )
    `
  })
}
