import { ParticipantId, ParticipantSummary } from "@workshop/domain"
import { Context, Effect, Layer, Schema } from "effect"
import { SqlClient, SqlSchema } from "effect/sql"
import { write } from "./statements.ts"

/**
 * Participants as their Responses and `removed_participants` know them; the
 * cookie is the only other record of a Participant.
 */
export class Participants extends Context.Service<
  Participants,
  {
    /** Everyone who has responded, most recently active first. */
    readonly list: Effect.Effect<ReadonlyArray<ParticipantSummary>>
    readonly isRemoved: (
      participantId: ParticipantId
    ) => Effect.Effect<boolean>
    readonly markRemoved: (
      participantId: ParticipantId,
      at: number
    ) => Effect.Effect<void>
  }
>()("workshop/Participants") {}

export const make = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient

  const list = SqlSchema.findAll({
    Request: Schema.Void,
    Result: Schema.Struct({
      participant_id: ParticipantId,
      response_count: Schema.Int,
      last_active_at: Schema.Int
    }),
    execute: () =>
      sql`
      SELECT participant_id, COUNT(*) AS response_count, MAX(updated_at) AS last_active_at
      FROM responses
      GROUP BY participant_id
      ORDER BY last_active_at DESC, participant_id
    `
  })(undefined).pipe(
    Effect.map((rows) =>
      rows.map((row) =>
        ParticipantSummary.make({
          id: row.participant_id,
          responseCount: row.response_count,
          lastActiveAt: row.last_active_at
        })
      )
    ),
    Effect.orDie
  )

  return Participants.of({
    list,
    isRemoved: Effect.fnUntraced(function*(participantId) {
      const rows = yield* sql`
        SELECT 1 FROM removed_participants WHERE participant_id = ${participantId}
      `
      return rows.length > 0
    }, Effect.orDie),
    markRemoved: write((participantId: ParticipantId, at: number) =>
      sql`
        INSERT INTO removed_participants (participant_id, removed_at) VALUES (${participantId}, ${at})
        ON CONFLICT DO NOTHING
      `
    )
  })
})

export const ParticipantsLayer = Layer.effect(Participants, make)
