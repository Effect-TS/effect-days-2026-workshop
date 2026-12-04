import {
  EntryResult,
  ParticipantId,
  ParticipantResponse,
  PollId,
  PollOptionId
} from "@workshop/domain"
import { Array, Context, Effect, Layer, Option, Schema } from "effect"
import { SqlClient, SqlSchema } from "effect/sql"
import { ValidResponse } from "../WorkshopRoomValidation.ts"
import { write } from "./statements.ts"

/** `responses`: each Participant's one Response per Poll. */
export class Responses extends Context.Service<
  Responses,
  {
    readonly find: (
      pollId: PollId,
      participantId: ParticipantId
    ) => Effect.Effect<Option.Option<ParticipantResponse>>
    readonly listForPoll: (
      pollId: PollId
    ) => Effect.Effect<ReadonlyMap<ParticipantId, ParticipantResponse>>
    /** Replaces the Participant's earlier Response to the Poll, if any. */
    readonly upsert: (input: {
      readonly pollId: PollId
      readonly participantId: ParticipantId
      readonly response: ValidResponse
      readonly at: number
    }) => Effect.Effect<void>
    readonly count: (pollId: PollId) => Effect.Effect<number>
    readonly optionCounts: (
      pollId: PollId
    ) => Effect.Effect<ReadonlyMap<PollOptionId, number>>
    /** Word cloud entries by count, leaving out hidden entries. */
    readonly entryCounts: (
      pollId: PollId
    ) => Effect.Effect<ReadonlyArray<EntryResult>>
    readonly removeForPoll: (pollId: PollId) => Effect.Effect<void>
    /** Returns the Polls that lost a Response. */
    readonly removeForParticipant: (
      participantId: ParticipantId
    ) => Effect.Effect<ReadonlyArray<PollId>>
  }
>()("workshop/Responses") {}

export const make = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient

  const findRows = SqlSchema.findAll({
    Request: Schema.Struct({
      pollId: PollId,
      participantId: Schema.optional(ParticipantId)
    }),
    Result: ResponseRow,
    execute: ({ pollId, participantId }) =>
      sql`
      SELECT poll_id, participant_id, option_id, text FROM responses
      WHERE poll_id = ${pollId}
        ${
        participantId === undefined
          ? sql``
          : sql`AND participant_id = ${participantId}`
      }
    `
  })

  const findOptionCounts = SqlSchema.findAll({
    Request: PollId,
    Result: Schema.Struct({ option_id: PollOptionId, count: Schema.Int }),
    execute: (pollId) =>
      sql`
      SELECT option_id, COUNT(*) AS count FROM responses
      WHERE poll_id = ${pollId} AND option_id IS NOT NULL
      GROUP BY option_id
    `
  })

  const findEntryCounts = SqlSchema.findAll({
    Request: PollId,
    Result: EntryResult,
    execute: (pollId) =>
      sql`
      SELECT text, COUNT(*) AS count FROM responses
      WHERE poll_id = ${pollId} AND text IS NOT NULL
        AND text NOT IN (SELECT text FROM hidden_entries WHERE poll_id = ${pollId})
      GROUP BY text
      ORDER BY count DESC, text
    `
  })

  const upsert = Effect.fnUntraced(function*(input: {
    readonly pollId: PollId
    readonly participantId: ParticipantId
    readonly response: ValidResponse
    readonly at: number
  }) {
    const { optionId, text } = ValidResponse.$match(input.response, {
      Choice: ({ optionId }) => ({ optionId, text: null }),
      Entry: ({ text }) => ({ optionId: null, text })
    })

    yield* sql`
      INSERT INTO responses (poll_id, participant_id, option_id, text, updated_at)
      VALUES (${input.pollId}, ${input.participantId}, ${optionId}, ${text}, ${input.at})
      ON CONFLICT (poll_id, participant_id) DO UPDATE SET
        option_id = excluded.option_id, text = excluded.text, updated_at = excluded.updated_at
    `
  }, Effect.orDie)

  return Responses.of({
    find: Effect.fnUntraced(function*(pollId, participantId) {
      const rows = yield* findRows({ pollId, participantId })
      return Option.map(Array.head(rows), toResponse)
    }, Effect.orDie),
    listForPoll: Effect.fnUntraced(function*(pollId) {
      const rows = yield* findRows({ pollId })
      return new Map(rows.map((row) => [row.participant_id, toResponse(row)]))
    }, Effect.orDie),
    upsert,
    count: Effect.fnUntraced(function*(pollId) {
      const [row] = yield* sql<{ readonly count: number }>`
        SELECT COUNT(*) AS count FROM responses WHERE poll_id = ${pollId}
      `
      return row?.count ?? 0
    }, Effect.orDie),
    optionCounts: Effect.fnUntraced(function*(pollId) {
      const rows = yield* findOptionCounts(pollId)
      return new Map(rows.map((row) => [row.option_id, row.count]))
    }, Effect.orDie),
    entryCounts: Effect.fnUntraced(function*(pollId) {
      return yield* findEntryCounts(pollId)
    }, Effect.orDie),
    removeForPoll: write((pollId: PollId) =>
      sql`DELETE FROM responses WHERE poll_id = ${pollId}`
    ),
    removeForParticipant: Effect.fnUntraced(function*(participantId) {
      const rows = yield* sql<{ readonly poll_id: PollId }>`
        DELETE FROM responses WHERE participant_id = ${participantId} RETURNING poll_id
      `
      return rows.map((row) => row.poll_id)
    }, Effect.orDie)
  })
})

export const ResponsesLayer = Layer.effect(Responses, make)

const ResponseRow = Schema.Struct({
  poll_id: PollId,
  participant_id: ParticipantId,
  option_id: Schema.NullOr(PollOptionId),
  text: Schema.NullOr(Schema.String)
})

const toResponse = (row: typeof ResponseRow.Type): ParticipantResponse =>
  ParticipantResponse.make({
    pollId: row.poll_id,
    optionId: row.option_id,
    text: row.text
  })
