import { Effect } from "effect"
import { SqlClient } from "effect/sql"

// AUTOINCREMENT keeps a deleted row's id from going to a new one, so a stream
// or page still open on the old id can't show the new row.
export default Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
  yield* sql`
    CREATE TABLE presentations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL
    )
  `
  yield* sql`
    CREATE TABLE polls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      presentation_id INTEGER NOT NULL REFERENCES presentations (id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      kind TEXT NOT NULL,
      question TEXT NOT NULL,
      status TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 0,
      hidden_results INTEGER NOT NULL DEFAULT 0,
      results_revealed INTEGER NOT NULL DEFAULT 0,
      timer_closes_at INTEGER,
      timer_seconds INTEGER
    )
  `
  yield* sql`CREATE INDEX polls_by_presentation ON polls (presentation_id, position)`
  yield* sql`CREATE UNIQUE INDEX polls_one_active ON polls (status) WHERE status = 'active'`
  yield* sql`
    CREATE TABLE poll_options (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      poll_id INTEGER NOT NULL REFERENCES polls (id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      label TEXT NOT NULL
    )
  `
  yield* sql`CREATE INDEX poll_options_by_poll ON poll_options (poll_id, position)`
})
