import {
  Poll,
  PollId,
  PollKind,
  PollOption,
  PollOptionId,
  PollStatus,
  PresentationId,
  type ResultsVisibility,
  RunningTimer
} from "@workshop/domain"
import { Array, Context, Effect, Layer, Option, Schema } from "effect"
import { SqlClient, SqlSchema, type Statement } from "effect/sql"

/** `polls`, their `poll_options` and the word cloud's `hidden_entries`. */
export class Polls extends Context.Service<
  Polls,
  {
    /** Every Poll, by Presentation and then position. */
    readonly list: Effect.Effect<ReadonlyArray<Poll>>
    readonly listByPresentation: (
      presentationId: PresentationId
    ) => Effect.Effect<ReadonlyArray<Poll>>
    readonly find: (pollId: PollId) => Effect.Effect<Option.Option<Poll>>
    readonly findActive: Effect.Effect<Option.Option<Poll>>
    /** Adds a draft Poll after the Presentation's last one. */
    readonly insert: (input: {
      readonly presentationId: PresentationId
      readonly kind: PollKind
      readonly question: string
      readonly labels: ReadonlyArray<string>
    }) => Effect.Effect<Poll>
    /** Options keep their ids by position. */
    readonly update: (
      poll: Poll,
      input: {
        readonly question: string
        readonly labels: ReadonlyArray<string>
      }
    ) => Effect.Effect<void>
    /** Removes the Poll with its options and hidden entries, not its Responses. */
    readonly remove: (pollId: PollId) => Effect.Effect<void>
    /** Any change of status stops a Timed Poll's timer. */
    readonly setStatus: (
      pollId: PollId,
      status: PollStatus
    ) => Effect.Effect<void>
    readonly setTimer: (
      pollId: PollId,
      timer: RunningTimer
    ) => Effect.Effect<void>
    readonly setPositions: (
      pollIds: ReadonlyArray<PollId>
    ) => Effect.Effect<void>
    /** Turning it on hides the results again even if they were revealed. */
    readonly setHiddenResults: (
      pollId: PollId,
      hiddenResults: boolean
    ) => Effect.Effect<void>
    readonly revealResults: (pollId: PollId) => Effect.Effect<void>
    readonly hideEntry: (pollId: PollId, text: string) => Effect.Effect<void>
    readonly clearHiddenEntries: (pollId: PollId) => Effect.Effect<void>
  }
>()("workshop/Polls") {}

export const make = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient

  const findRows = (where: Statement.Fragment) =>
    SqlSchema.findAll({
      Request: Schema.Void,
      Result: PollRow,
      execute: () =>
        sql`
        SELECT id, presentation_id, kind, question, status, hidden_results, results_revealed, timer_closes_at, timer_seconds,
          (SELECT COUNT(*) FROM responses WHERE responses.poll_id = polls.id) AS response_count
        FROM polls ${where}
        ORDER BY presentation_id, position
      `
    })(undefined)

  const findOptions = SqlSchema.findAll({
    Request: Schema.Array(PollId),
    Result: OptionRow,
    execute: (pollIds) =>
      sql`
      SELECT id, poll_id, label FROM poll_options
      WHERE ${sql.in("poll_id", pollIds)}
      ORDER BY poll_id, position
    `
  })

  const select = Effect.fnUntraced(function*(where: Statement.Fragment) {
    const rows = yield* findRows(where)
    if (!Array.isReadonlyArrayNonEmpty(rows)) {
      return []
    }

    const options = Array.groupBy(
      yield* findOptions(rows.map((row) => row.id)),
      (option) => String(option.poll_id)
    )
    return rows.map((row) => toPoll(row, options[String(row.id)] ?? []))
  }, Effect.orDie)

  const selectOne = Effect.fnUntraced(function*(where: Statement.Fragment) {
    return Array.head(yield* select(where))
  })

  const insert = Effect.fnUntraced(function*(input: {
    readonly presentationId: PresentationId
    readonly kind: PollKind
    readonly question: string
    readonly labels: ReadonlyArray<string>
  }) {
    const [row] = yield* sql<{ readonly id: PollId }>`
      INSERT INTO polls (presentation_id, position, kind, question, status)
      VALUES (
        ${input.presentationId},
        (SELECT COALESCE(MAX(position), -1) + 1 FROM polls WHERE presentation_id = ${input.presentationId}),
        ${input.kind},
        ${input.question},
        'draft'
      )
      RETURNING id
    `
    const pollId = row!.id
    const options = yield* Effect.forEach(
      input.labels,
      (label, position) =>
        sql<{ readonly id: PollOptionId }>`
        INSERT INTO poll_options (poll_id, position, label) VALUES (${pollId}, ${position}, ${label}) RETURNING id
      `.pipe(
          Effect.map(([option]) => PollOption.make({ id: option!.id, label }))
        )
    )

    return Poll.make({
      id: pollId,
      presentationId: input.presentationId,
      kind: input.kind,
      question: input.question,
      status: "draft",
      responseCount: 0,
      resultsVisibility: "shown",
      timer: null,
      options
    })
  }, Effect.orDie)

  const update = Effect.fnUntraced(function*(
    poll: Poll,
    input: { readonly question: string; readonly labels: ReadonlyArray<string> }
  ) {
    yield* sql`UPDATE polls SET question = ${input.question} WHERE id = ${poll.id}`
    for (const [position, label] of input.labels.entries()) {
      const maybeExisting = Array.get(poll.options, position)
      if (Option.isNone(maybeExisting)) {
        yield* sql`INSERT INTO poll_options (poll_id, position, label) VALUES (${poll.id}, ${position}, ${label})`
      } else {
        yield* sql`UPDATE poll_options SET label = ${label} WHERE id = ${maybeExisting.value.id}`
      }
    }
    for (const removed of poll.options.slice(input.labels.length)) {
      yield* sql`DELETE FROM poll_options WHERE id = ${removed.id}`
    }
  }, Effect.orDie)

  const remove = Effect.fnUntraced(function*(pollId: PollId) {
    yield* sql`DELETE FROM hidden_entries WHERE poll_id = ${pollId}`
    yield* sql`DELETE FROM poll_options WHERE poll_id = ${pollId}`
    yield* sql`DELETE FROM polls WHERE id = ${pollId}`
  }, Effect.orDie)

  const setPositions = Effect.fnUntraced(function*(
    pollIds: ReadonlyArray<PollId>
  ) {
    for (const [position, pollId] of pollIds.entries()) {
      yield* sql`UPDATE polls SET position = ${position} WHERE id = ${pollId}`
    }
  }, Effect.orDie)

  return Polls.of({
    list: select(sql``),
    listByPresentation: Effect.fnUntraced(function*(presentationId) {
      return yield* select(sql`WHERE presentation_id = ${presentationId}`)
    }),
    find: Effect.fnUntraced(function*(pollId) {
      return yield* selectOne(sql`WHERE id = ${pollId}`)
    }),
    findActive: selectOne(sql`WHERE status = 'active'`),
    insert,
    update,
    remove,
    setStatus: Effect.fnUntraced(function*(pollId, status) {
      yield* sql`UPDATE polls SET status = ${status}, timer_closes_at = NULL, timer_seconds = NULL WHERE id = ${pollId}`
    }, Effect.orDie),
    setTimer: Effect.fnUntraced(function*(pollId, timer) {
      yield* sql`
        UPDATE polls SET timer_closes_at = ${timer.closesAt}, timer_seconds = ${timer.seconds}
        WHERE id = ${pollId}
      `
    }, Effect.orDie),
    setPositions,
    setHiddenResults: Effect.fnUntraced(function*(pollId, hiddenResults) {
      yield* sql`
        UPDATE polls SET hidden_results = ${
        hiddenResults ? 1 : 0
      }, results_revealed = 0
        WHERE id = ${pollId}
      `
    }, Effect.orDie),
    revealResults: Effect.fnUntraced(function*(pollId) {
      yield* sql`UPDATE polls SET results_revealed = 1 WHERE id = ${pollId}`
    }, Effect.orDie),
    hideEntry: Effect.fnUntraced(function*(pollId, text) {
      yield* sql`
        INSERT INTO hidden_entries (poll_id, text) VALUES (${pollId}, ${text}) ON CONFLICT DO NOTHING
      `
    }, Effect.orDie),
    clearHiddenEntries: Effect.fnUntraced(function*(pollId) {
      yield* sql`DELETE FROM hidden_entries WHERE poll_id = ${pollId}`
    }, Effect.orDie)
  })
})

export const PollsLayer = Layer.effect(Polls, make)

const PollRow = Schema.Struct({
  id: PollId,
  presentation_id: PresentationId,
  kind: PollKind,
  question: Schema.String,
  status: PollStatus,
  response_count: Schema.Int,
  hidden_results: Schema.Int,
  results_revealed: Schema.Int,
  timer_closes_at: Schema.NullOr(Schema.Int),
  timer_seconds: Schema.NullOr(Schema.Int)
})

const OptionRow = Schema.Struct({
  id: PollOptionId,
  poll_id: PollId,
  label: Schema.String
})

const toPoll = (
  row: typeof PollRow.Type,
  options: ReadonlyArray<typeof OptionRow.Type>
): Poll =>
  Poll.make({
    id: row.id,
    presentationId: row.presentation_id,
    kind: row.kind,
    question: row.question,
    status: row.status,
    responseCount: row.response_count,
    resultsVisibility: toResultsVisibility(row),
    timer: row.timer_closes_at === null || row.timer_seconds === null
      ? null
      : RunningTimer.make({
        closesAt: row.timer_closes_at,
        seconds: row.timer_seconds
      }),
    options: options.map(({ id, label }) => PollOption.make({ id, label }))
  })

const toResultsVisibility = (row: typeof PollRow.Type): ResultsVisibility =>
  row.hidden_results === 0
    ? "shown"
    : row.results_revealed === 0
    ? "hidden"
    : "revealed"
