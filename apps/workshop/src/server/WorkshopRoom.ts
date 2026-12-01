/**
 * The Workshop room service: all Workshop logic and state (ADR 0003).
 *
 * It depends only on `SqlClient` (and the Effect clock), so the Durable
 * Object hosts it on its own SQLite storage and tests host it on in-memory
 * `@effect/sql-sqlite-node`. Building the layer migrates the schema.
 */
import {
  InvalidPoll,
  InvalidPresentation,
  MAX_POLL_OPTIONS,
  MIN_POLL_OPTIONS,
  Poll,
  PollOption,
  Presentation,
  PollId,
  PollOptionId,
  PresentationId,
  PresentationNotFound
} from "@workshop/domain"
import { Context, Effect, Layer, Option, Schema } from "effect"
import { Migrator, SqlClient, SqlSchema } from "effect/sql"
import { migrations } from "./WorkshopRoomMigrations.ts"

export const MAX_TITLE_LENGTH = 100
export const MAX_QUESTION_LENGTH = 200
export const MAX_OPTION_LABEL_LENGTH = 60

export class WorkshopRoom extends Context.Service<
  WorkshopRoom,
  {
    /** Every Presentation with its Polls in order, oldest Presentation first. */
    readonly listPresentations: Effect.Effect<ReadonlyArray<Presentation>>
    readonly createPresentation: (input: { readonly title: string }) => Effect.Effect<Presentation, InvalidPresentation>
    /** Appends a Multiple Choice Poll to the end of a Presentation. */
    readonly addMultipleChoicePoll: (input: {
      readonly presentationId: PresentationId
      readonly question: string
      readonly options: ReadonlyArray<string>
    }) => Effect.Effect<Poll, InvalidPoll | PresentationNotFound>
  }
>()("workshop/WorkshopRoom") {}

export const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient

  yield* Migrator.make({})({ loader: Migrator.fromRecord(migrations) }).pipe(Effect.orDie)

  const findPresentations = SqlSchema.findAll({
    Request: Schema.Void,
    Result: PresentationRow,
    execute: () => sql`SELECT id, title FROM presentations ORDER BY id`
  })

  const findPresentation = SqlSchema.findOneOption({
    Request: Schema.Int,
    Result: PresentationRow,
    execute: (id) => sql`SELECT id, title FROM presentations WHERE id = ${id}`
  })

  const findPolls = SqlSchema.findAll({
    Request: Schema.Void,
    Result: PollRow,
    execute: () => sql`
      SELECT id, presentation_id, kind, question, status
      FROM polls
      ORDER BY presentation_id, position
    `
  })

  const findOptions = SqlSchema.findAll({
    Request: Schema.Void,
    Result: OptionRow,
    execute: () => sql`SELECT id, poll_id, label FROM poll_options ORDER BY poll_id, position`
  })

  const listPresentations = Effect.gen(function* () {
    const [presentations, polls, options] = yield* Effect.all([
      findPresentations(undefined),
      findPolls(undefined),
      findOptions(undefined)
    ])
    const optionsByPoll = groupBy(options, (option) => option.poll_id)
    const pollsByPresentation = groupBy(
      polls.map((poll) => toPoll(poll, optionsByPoll.get(poll.id) ?? [])),
      (poll): number => poll.presentationId
    )
    return presentations.map(
      (row) =>
        new Presentation({
          id: PresentationId.make(row.id),
          title: row.title,
          polls: pollsByPresentation.get(row.id) ?? []
        })
    )
  }).pipe(Effect.orDie)

  const createPresentation = Effect.fn("WorkshopRoom.createPresentation")(function* (input: {
    readonly title: string
  }) {
    const title = input.title.trim()
    if (title.length === 0 || title.length > MAX_TITLE_LENGTH) {
      return yield* new InvalidPresentation({
        message: `A Presentation title must be 1 to ${MAX_TITLE_LENGTH} characters.`
      })
    }
    const [row] = yield* sql<{ readonly id: number }>`
      INSERT INTO presentations (title) VALUES (${title}) RETURNING id
    `.pipe(Effect.orDie)
    return new Presentation({ id: PresentationId.make(row!.id), title, polls: [] })
  })

  const addMultipleChoicePoll = Effect.fn("WorkshopRoom.addMultipleChoicePoll")(function* (input: {
    readonly presentationId: PresentationId
    readonly question: string
    readonly options: ReadonlyArray<string>
  }) {
    const { question, labels } = yield* validateMultipleChoicePoll(input)

    const presentation = yield* findPresentation(input.presentationId).pipe(Effect.orDie)
    if (Option.isNone(presentation)) {
      return yield* new PresentationNotFound({ message: "That Presentation doesn't exist." })
    }

    return yield* Effect.gen(function* () {
      const [pollRow] = yield* sql<{ readonly id: number }>`
        INSERT INTO polls (presentation_id, position, kind, question, status)
        VALUES (
          ${input.presentationId},
          (SELECT COALESCE(MAX(position), -1) + 1 FROM polls WHERE presentation_id = ${input.presentationId}),
          'multipleChoice',
          ${question},
          'draft'
        )
        RETURNING id
      `
      const pollId = pollRow!.id
      const options: Array<typeof OptionRow.Type> = []
      for (const [position, label] of labels.entries()) {
        const [optionRow] = yield* sql<{ readonly id: number }>`
          INSERT INTO poll_options (poll_id, position, label) VALUES (${pollId}, ${position}, ${label}) RETURNING id
        `
        options.push({ id: optionRow!.id, poll_id: pollId, label })
      }
      return toPoll(
        { id: pollId, presentation_id: input.presentationId, kind: "multipleChoice", question, status: "draft" },
        options
      )
    }).pipe(sql.withTransaction, Effect.orDie)
  })

  return WorkshopRoom.of({ listPresentations, createPresentation, addMultipleChoicePoll })
})

export const layer = Layer.effect(WorkshopRoom, make)

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const PresentationRow = Schema.Struct({
  id: Schema.Int,
  title: Schema.String
})

const PollRow = Schema.Struct({
  id: Schema.Int,
  presentation_id: Schema.Int,
  kind: Schema.Literal("multipleChoice"),
  question: Schema.String,
  status: Schema.Literals(["draft", "active", "closed"])
})

const OptionRow = Schema.Struct({
  id: Schema.Int,
  poll_id: Schema.Int,
  label: Schema.String
})

function toPoll(row: typeof PollRow.Type, options: ReadonlyArray<typeof OptionRow.Type>): Poll {
  return Poll.make({
    id: PollId.make(row.id),
    presentationId: PresentationId.make(row.presentation_id),
    kind: row.kind,
    question: row.question,
    status: row.status,
    options: options.map((option) => PollOption.make({ id: PollOptionId.make(option.id), label: option.label }))
  })
}

function validateMultipleChoicePoll(input: {
  readonly question: string
  readonly options: ReadonlyArray<string>
}): Effect.Effect<{ readonly question: string; readonly labels: ReadonlyArray<string> }, InvalidPoll> {
  const question = input.question.trim()
  if (question.length === 0 || question.length > MAX_QUESTION_LENGTH) {
    return Effect.fail(new InvalidPoll({ message: `A question must be 1 to ${MAX_QUESTION_LENGTH} characters.` }))
  }
  const labels = input.options.map((label) => label.trim())
  if (labels.length < MIN_POLL_OPTIONS || labels.length > MAX_POLL_OPTIONS) {
    return Effect.fail(
      new InvalidPoll({
        message: `A Multiple Choice Poll needs ${MIN_POLL_OPTIONS} to ${MAX_POLL_OPTIONS} options.`
      })
    )
  }
  if (labels.some((label) => label.length === 0 || label.length > MAX_OPTION_LABEL_LENGTH)) {
    return Effect.fail(new InvalidPoll({ message: `Each option must be 1 to ${MAX_OPTION_LABEL_LENGTH} characters.` }))
  }
  return Effect.succeed({ question, labels })
}

function groupBy<A, K>(items: ReadonlyArray<A>, key: (item: A) => K): Map<K, Array<A>> {
  const groups = new Map<K, Array<A>>()
  for (const item of items) {
    const k = key(item)
    const group = groups.get(k)
    if (group === undefined) {
      groups.set(k, [item])
    } else {
      group.push(item)
    }
  }
  return groups
}
