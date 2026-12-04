import { Effect } from "effect"
import { SqlClient } from "effect/sql"

export default Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
  yield* sql`
    CREATE TABLE join_code (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      code TEXT NOT NULL,
      version INTEGER NOT NULL
    )
  `
  // Removed Participants' cookies stay valid until they expire.
  yield* sql`
    CREATE TABLE removed_participants (
      participant_id TEXT PRIMARY KEY,
      removed_at INTEGER NOT NULL
    )
  `
})
