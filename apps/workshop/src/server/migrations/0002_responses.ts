import { Effect } from "effect"
import { SqlClient } from "effect/sql"

export default Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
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
  yield* sql`
    CREATE TABLE hidden_entries (
      poll_id INTEGER NOT NULL REFERENCES polls (id) ON DELETE CASCADE,
      text TEXT NOT NULL,
      PRIMARY KEY (poll_id, text)
    )
  `
})
