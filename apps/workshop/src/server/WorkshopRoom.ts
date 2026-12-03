/**
 * The Workshop room service: all Workshop logic and state (ADR 0003).
 *
 * It depends only on `SqlClient`, the Effect clock and `WorkshopConfig` (for
 * the starting Join Code), so the Durable Object hosts it on its own SQLite
 * storage and tests host it on in-memory `@effect/sql-sqlite-node`. Building
 * the layer migrates the schema and stores the starting Join Code if there is
 * none yet.
 */
import {
  EntryResult,
  InvalidJoinCode,
  InvalidPoll,
  InvalidPollReason,
  type InvalidPresentation,
  type InvalidResponse,
  JoinCodeChanged,
  JoinCodeVersion,
  MAX_ENTRY_LENGTH,
  OptionResult,
  type Participant,
  ParticipantId,
  ParticipantPoll,
  ParticipantRemoved,
  ParticipantResponse,
  ParticipantSnapshot,
  ParticipantSummary,
  Poll,
  PollHasResponses,
  PollId,
  PollKind,
  PollNotActive,
  PollNotFound,
  PollOption,
  PollOptionId,
  type PollStatus,
  Presentation,
  PresentationId,
  PresentationNotFound,
  PresenterSnapshot,
  type ResponseInput,
  ResultsSnapshot,
  type ResultsVisibility
} from "@workshop/domain"
import {
  Array,
  Clock,
  Context,
  Data,
  Effect,
  Layer,
  Option,
  Redacted,
  Schema,
  type Scope
} from "effect"
import { Digest, Mac } from "effect/crypto"
import { Migrator, SqlClient, SqlSchema } from "effect/sql"
import * as Telemetry from "./Telemetry.ts"
import { WorkshopConfig } from "./WorkshopConfig.ts"
import { migrations } from "./WorkshopRoomMigrations.ts"
import {
  normaliseEntry,
  validateJoinCode,
  validatePoll,
  validateQuestion,
  validateResponse,
  validateTitle,
  ValidResponse
} from "./WorkshopRoomValidation.ts"

export class WorkshopRoom extends Context.Service<
  WorkshopRoom,
  {
    /** Every Presentation with its Polls in order, oldest Presentation first. */
    readonly listPresentations: Effect.Effect<ReadonlyArray<Presentation>>
    readonly createPresentation: (
      input: { readonly title: string }
    ) => Effect.Effect<Presentation, InvalidPresentation>
    readonly renamePresentation: (input: {
      readonly presentationId: PresentationId
      readonly title: string
    }) => Effect.Effect<
      Presentation,
      InvalidPresentation | PresentationNotFound
    >
    /** Deletes a Presentation with its Polls and their Responses. */
    readonly deletePresentation: (
      presentationId: PresentationId
    ) => Effect.Effect<void, PresentationNotFound>
    /** Appends a Multiple Choice Poll to the end of a Presentation. */
    readonly addMultipleChoicePoll: (input: {
      readonly presentationId: PresentationId
      readonly question: string
      readonly options: ReadonlyArray<string>
    }) => Effect.Effect<Poll, InvalidPoll | PresentationNotFound>
    /** Appends a Word Cloud Poll to the end of a Presentation. */
    readonly addWordCloudPoll: (input: {
      readonly presentationId: PresentationId
      readonly question: string
    }) => Effect.Effect<Poll, InvalidPoll | PresentationNotFound>
    /** Puts a Presentation's Polls in the given order; `pollIds` must list each of them once. */
    readonly reorderPolls: (input: {
      readonly presentationId: PresentationId
      readonly pollIds: ReadonlyArray<PollId>
    }) => Effect.Effect<Presentation, InvalidPoll | PresentationNotFound>
    /**
     * Changes a Poll's question and option labels. Options keep their ids by
     * position. The options can't change while the Poll has Responses.
     */
    readonly editPoll: (input: {
      readonly pollId: PollId
      readonly question: string
      readonly options: ReadonlyArray<string>
    }) => Effect.Effect<Poll, InvalidPoll | PollHasResponses | PollNotFound>
    /** Deletes a Poll with its Responses. */
    readonly deletePoll: (pollId: PollId) => Effect.Effect<void, PollNotFound>
    /**
     * Makes a Poll the Active Poll, closing the current one in the same
     * transaction. Reopens a Closed Poll. Activating the Active Poll changes nothing.
     */
    readonly activatePoll: (pollId: PollId) => Effect.Effect<Poll, PollNotFound>
    /** Stops a Poll taking Responses. Closing a Draft or Closed Poll changes nothing. */
    readonly closePoll: (pollId: PollId) => Effect.Effect<Poll, PollNotFound>
    /** Removes every Response to a Poll and its hidden entries, which unlocks editing its options. */
    readonly clearResponses: (
      pollId: PollId
    ) => Effect.Effect<Poll, PollNotFound>
    /**
     * Leaves a Word Cloud entry (matched after normalising) out of the Poll's
     * results, now and if it's given again. Returns the results after it.
     */
    readonly hideEntry: (input: {
      readonly pollId: PollId
      readonly text: string
    }) => Effect.Effect<ResultsSnapshot, InvalidPoll | PollNotFound>
    /**
     * Turns Hidden Results on or off. Turning it on hides the results again
     * even if they were revealed before.
     */
    readonly setHiddenResults: (input: {
      readonly pollId: PollId
      readonly hiddenResults: boolean
    }) => Effect.Effect<Poll, PollNotFound>
    /** Shows a Poll's Hidden Results to every results view. */
    readonly revealResults: (
      pollId: PollId
    ) => Effect.Effect<Poll, PollNotFound>
    /**
     * A Poll's status, question, total and revision, with a count per option
     * (Multiple Choice) or per visible entry (Word Cloud). While results are
     * hidden, only the total.
     */
    readonly getResults: (
      pollId: PollId
    ) => Effect.Effect<ResultsSnapshot, PollNotFound>
    /**
     * Sets this Participant's Response to the Active Poll, replacing any
     * earlier one (an upsert). Word Cloud entries are normalised first.
     * Returns the Participant snapshot after it.
     */
    readonly respond: (input: {
      readonly participant: Participant
      readonly pollId: PollId
      readonly response: ResponseInput
    }) => Effect.Effect<
      ParticipantSnapshot,
      | PollNotFound
      | PollNotActive
      | InvalidResponse
      | ParticipantRemoved
      | JoinCodeChanged
    >
    /** Every Participant who has a Response, most recently active first. */
    readonly listParticipants: Effect.Effect<ReadonlyArray<ParticipantSummary>>
    /**
     * Deletes every Response from this Participant and refuses their Responses
     * from now on, even while their cookie is still valid. Removing a
     * Participant twice, or one who never responded, is harmless.
     */
    readonly removeParticipant: (
      participantId: ParticipantId
    ) => Effect.Effect<void>
    /**
     * The Active Poll (no results), if any, and this Participant's own
     * Response to it. Fails if the Join Code changed since they joined.
     */
    readonly getParticipantSnapshot: (
      participant: Participant
    ) => Effect.Effect<ParticipantSnapshot, JoinCodeChanged>
    /**
     * {@link getParticipantSnapshot} for many Participants at once, reading
     * the Active Poll once rather than per Participant. It doesn't check the
     * Join Code: live streams are ended when it changes.
     */
    readonly getParticipantSnapshots: (
      participantIds: Iterable<ParticipantId>
    ) => Effect.Effect<ReadonlyMap<ParticipantId, ParticipantSnapshot>>
    /** The Workshop's current Join Code. */
    readonly getJoinCode: Effect.Effect<string>
    /**
     * Checks a Join Code a device sent, in constant time, and returns its
     * version for the device's Participant cookie.
     */
    readonly verifyJoinCode: (
      joinCode: string
    ) => Effect.Effect<JoinCodeVersion, InvalidJoinCode>
    /**
     * Replaces the Join Code and bumps its version, which signs every
     * Participant out: they must join again with the new code. Their
     * Responses stay. Setting the same code again still signs them out.
     */
    readonly changeJoinCode: (
      joinCode: string
    ) => Effect.Effect<void, InvalidJoinCode>
    /** The Join Code, and the Active Poll's results if the Active Poll belongs to this Presentation. */
    readonly getPresenterSnapshot: (
      presentationId: PresentationId
    ) => Effect.Effect<PresenterSnapshot, PresentationNotFound>
    /**
     * Calls `listener` with every committed change that can alter a
     * snapshot, until the scope closes. It runs in the fiber that made the
     * change, right after the commit, so it sees that request's context
     * (its span, its event). A listener's failure is logged, never the
     * change's.
     */
    readonly onChange: (
      listener: (change: WorkshopChange) => Effect.Effect<void>
    ) => Effect.Effect<void, never, Scope.Scope>
  }
>()("workshop/WorkshopRoom") {}

/** Which Poll a change touched, and the Presentation it belongs to. */
export interface PollRef {
  readonly pollId: PollId
  readonly presentationId: PresentationId
}

/** A committed change that can alter a snapshot, passed to `WorkshopRoom.onChange` listeners. */
export type WorkshopChange = Data.TaggedEnum<{
  /** The Active Poll changed: these Polls were activated or closed. */
  ActivePollChanged: { readonly polls: ReadonlyArray<PollRef> }
  /** A Participant set or changed their Response to a Poll. */
  ResponseChanged: {
    readonly poll: PollRef
    readonly participantId: ParticipantId
  }
  /**
   * A Poll's question, options, Responses or Hidden Results changed, or it was deleted.
   * `wasActive` means Participants see the change too.
   */
  PollChanged: { readonly poll: PollRef; readonly wasActive: boolean }
  /** A Facilitator changed the Join Code: every Participant is signed out, and every Presenter View shows the new one. */
  JoinCodeChanged: {}
}>
export const WorkshopChange = Data.taggedEnum<WorkshopChange>()

export const make = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
  const config = yield* WorkshopConfig
  const digest = yield* Digest.Digest
  const listeners = new Set<(change: WorkshopChange) => Effect.Effect<void>>()
  const publish = (change: WorkshopChange) =>
    Effect.forEach(
      listeners,
      (listener) =>
        listener(change).pipe(
          Effect.catchCause((cause) =>
            Effect.logError("A Workshop change listener failed", cause)
          )
        ),
      { discard: true }
    )

  const onChange = (
    listener: (change: WorkshopChange) => Effect.Effect<void>
  ) =>
    Effect.acquireRelease(
      Effect.sync(() => listeners.add(listener)),
      () => Effect.sync(() => listeners.delete(listener))
    ).pipe(Effect.asVoid)

  const publishPollChanged = (poll: Poll) =>
    publish(
      WorkshopChange.PollChanged({
        poll: { pollId: poll.id, presentationId: poll.presentationId },
        wasActive: poll.status === "active"
      })
    )

  /** Only results views show Hidden Results, so Participants aren't told. */
  const publishResultsChanged = (poll: Poll) =>
    publish(
      WorkshopChange.PollChanged({
        poll: { pollId: poll.id, presentationId: poll.presentationId },
        wasActive: false
      })
    )

  /** Runs a change in one SQLite transaction; a SQL failure is a defect. */
  const transaction = <A, E, R>(self: Effect.Effect<A, E, R>) =>
    sql.withTransaction(self).pipe(Effect.catchTag("SqlError", Effect.die))

  /** Takes the next Workshop revision. Call it inside the change's transaction. */
  const nextRevision = sql<{ readonly revision: number }>`
    UPDATE workshop_revision SET revision = revision + 1 WHERE id = 1 RETURNING revision
  `.pipe(
    Effect.map(([row]) => row!.revision),
    Effect.orDie
  )

  const currentRevision = sql<
    { readonly revision: number }
  >`SELECT revision FROM workshop_revision WHERE id = 1`.pipe(
    Effect.map(([row]) => row!.revision),
    Effect.orDie
  )

  yield* Migrator.make({})({ loader: Migrator.fromRecord(migrations) }).pipe(
    Effect.orDie
  )

  const startingJoinCode = yield* validateJoinCode(
    Redacted.value(config.joinCode)
  ).pipe(Effect.orDie)
  yield* sql`
    INSERT INTO join_code (id, code, version) VALUES (1, ${startingJoinCode}, 1) ON CONFLICT DO NOTHING
  `.pipe(Effect.orDie)

  const currentJoinCode = sql<
    { readonly code: string; readonly version: number }
  >`
    SELECT code, version FROM join_code WHERE id = 1
  `.pipe(
    Effect.map(([row]) => ({
      code: row!.code,
      version: JoinCodeVersion.make(row!.version)
    })),
    Effect.orDie
  )

  /** Fails unless `participant` joined with the current Join Code. */
  const checkJoinCode = Effect.fnUntraced(function*(participant: Participant) {
    const { version } = yield* currentJoinCode
    if (participant.joinCodeVersion !== version) {
      return yield* new JoinCodeChanged({
        message:
          "The Join Code has changed. Scan the QR code on the screen again."
      })
    }
  })

  const verifyJoinCode = Effect.fn("WorkshopRoom.verifyJoinCode")(
    function*(joinCode: string) {
      const current = yield* currentJoinCode

      // Hashing first gives both sides the same length for the timing-safe compare.
      const [given, expected] = yield* Effect.all([
        digest.digest(Digest.sha256, encoder.encode(joinCode.trim())),
        digest.digest(Digest.sha256, encoder.encode(current.code))
      ])
      if (
        joinCode.trim().length === 0 || !Mac.timingSafeEqual(given, expected)
      ) {
        return yield* new InvalidJoinCode({
          message:
            "This link isn't valid. Scan the QR code on the screen again."
        })
      }

      return current.version
    }
  )

  const changeJoinCode = Effect.fn("WorkshopRoom.changeJoinCode")(
    function*(input: string) {
      const joinCode = yield* validateJoinCode(input)

      const version = yield* Effect.gen(function*() {
        yield* nextRevision
        const [row] = yield* sql<{ readonly version: number }>`
        UPDATE join_code SET code = ${joinCode}, version = version + 1 WHERE id = 1 RETURNING version
      `

        return row!.version
      }).pipe(transaction)

      yield* Effect.annotateCurrentSpan(Telemetry.Attr.joinCodeVersion, version)
      yield* publish(WorkshopChange.JoinCodeChanged())
    }
  )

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
    execute: () =>
      sql`
      SELECT id, presentation_id, kind, question, status, hidden_results, results_revealed,
        (SELECT COUNT(*) FROM responses WHERE responses.poll_id = polls.id) AS response_count
      FROM polls
      ORDER BY presentation_id, position
    `
  })

  const findOptions = SqlSchema.findAll({
    Request: Schema.Void,
    Result: OptionRow,
    execute: () =>
      sql`SELECT id, poll_id, label FROM poll_options ORDER BY poll_id, position`
  })

  const listPresentations = Effect.gen(function*() {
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

    return presentations.map((row) =>
      Presentation.make({
        id: PresentationId.make(row.id),
        title: row.title,
        polls: pollsByPresentation.get(row.id) ?? []
      })
    )
  }).pipe(Effect.orDie, Effect.withSpan("WorkshopRoom.listPresentations"))

  const createPresentation = Effect.fn("WorkshopRoom.createPresentation")(
    function*(input: {
      readonly title: string
    }) {
      const title = yield* validateTitle(input.title)
      const [row] = yield* sql<{ readonly id: number }>`
      INSERT INTO presentations (title) VALUES (${title}) RETURNING id
    `.pipe(Effect.orDie)
      yield* Effect.annotateCurrentSpan(Telemetry.Attr.presentationId, row!.id)

      return Presentation.make({
        id: PresentationId.make(row!.id),
        title,
        polls: []
      })
    }
  )

  const loadPresentation = Effect.fnUntraced(
    function*(presentationId: PresentationId) {
      const presentations = yield* listPresentations
      const maybePresentation = Array.findFirst(
        presentations,
        (presentation) => presentation.id === presentationId
      )
      if (Option.isNone(maybePresentation)) {
        return yield* new PresentationNotFound({
          message: "That Presentation doesn't exist."
        })
      }

      return maybePresentation.value
    }
  )

  const renamePresentation = Effect.fn("WorkshopRoom.renamePresentation")(
    function*(input: {
      readonly presentationId: PresentationId
      readonly title: string
    }) {
      const title = yield* validateTitle(input.title)
      yield* loadPresentation(input.presentationId)

      yield* sql`UPDATE presentations SET title = ${title} WHERE id = ${input.presentationId}`
        .pipe(Effect.orDie)

      return yield* loadPresentation(input.presentationId)
    }
  )

  const deletePresentation = Effect.fn("WorkshopRoom.deletePresentation")(
    function*(presentationId: PresentationId) {
      const maybeActive = yield* Effect.gen(function*() {
        yield* loadPresentation(presentationId)
        const maybeActive = yield* findActivePoll(undefined).pipe(Effect.orDie)

        yield* nextRevision
        yield* sql`
        DELETE FROM responses WHERE poll_id IN (SELECT id FROM polls WHERE presentation_id = ${presentationId})
      `.pipe(Effect.orDie)
        yield* sql`
        DELETE FROM hidden_entries WHERE poll_id IN (SELECT id FROM polls WHERE presentation_id = ${presentationId})
      `.pipe(Effect.orDie)
        yield* sql`
        DELETE FROM poll_options WHERE poll_id IN (SELECT id FROM polls WHERE presentation_id = ${presentationId})
      `.pipe(Effect.orDie)
        yield* sql`DELETE FROM polls WHERE presentation_id = ${presentationId}`
          .pipe(Effect.orDie)
        yield* sql`DELETE FROM presentations WHERE id = ${presentationId}`.pipe(
          Effect.orDie
        )

        return maybeActive
      }).pipe(transaction)

      if (
        Option.isSome(maybeActive) &&
        maybeActive.value.presentation_id === presentationId
      ) {
        yield* publish(
          WorkshopChange.PollChanged({
            poll: { pollId: PollId.make(maybeActive.value.id), presentationId },
            wasActive: true
          })
        )
      }
    }
  )

  const addMultipleChoicePoll = Effect.fn("WorkshopRoom.addMultipleChoicePoll")(
    function*(input: {
      readonly presentationId: PresentationId
      readonly question: string
      readonly options: ReadonlyArray<string>
    }) {
      const { question, labels } = yield* validatePoll("multipleChoice", input)

      const maybePresentation = yield* findPresentation(input.presentationId)
        .pipe(Effect.orDie)
      if (Option.isNone(maybePresentation)) {
        return yield* new PresentationNotFound({
          message: "That Presentation doesn't exist."
        })
      }

      return yield* Effect.gen(function*() {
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
        const options = yield* Effect.forEach(
          labels,
          (label, position) =>
            sql<{ readonly id: number }>`
          INSERT INTO poll_options (poll_id, position, label) VALUES (${pollId}, ${position}, ${label}) RETURNING id
        `.pipe(
              Effect.map(([optionRow]): typeof OptionRow.Type => ({
                id: optionRow!.id,
                poll_id: pollId,
                label
              }))
            )
        )

        return toPoll(
          {
            id: pollId,
            presentation_id: input.presentationId,
            kind: "multipleChoice",
            question,
            status: "draft",
            response_count: 0,
            hidden_results: 0,
            results_revealed: 0
          },
          options
        )
      }).pipe(transaction)
    }
  )

  const addWordCloudPoll = Effect.fn("WorkshopRoom.addWordCloudPoll")(
    function*(input: {
      readonly presentationId: PresentationId
      readonly question: string
    }) {
      const question = yield* validateQuestion(input.question)

      const maybePresentation = yield* findPresentation(input.presentationId)
        .pipe(Effect.orDie)
      if (Option.isNone(maybePresentation)) {
        return yield* new PresentationNotFound({
          message: "That Presentation doesn't exist."
        })
      }

      const [pollRow] = yield* sql<{ readonly id: number }>`
      INSERT INTO polls (presentation_id, position, kind, question, status)
      VALUES (
        ${input.presentationId},
        (SELECT COALESCE(MAX(position), -1) + 1 FROM polls WHERE presentation_id = ${input.presentationId}),
        'wordCloud',
        ${question},
        'draft'
      )
      RETURNING id
    `.pipe(Effect.orDie)

      return toPoll(
        {
          id: pollRow!.id,
          presentation_id: input.presentationId,
          kind: "wordCloud",
          question,
          status: "draft",
          response_count: 0,
          hidden_results: 0,
          results_revealed: 0
        },
        []
      )
    }
  )

  const findActivePoll = SqlSchema.findOneOption({
    Request: Schema.Void,
    Result: PollRow,
    execute: () =>
      sql`
      SELECT id, presentation_id, kind, question, status, hidden_results, results_revealed,
        (SELECT COUNT(*) FROM responses WHERE responses.poll_id = polls.id) AS response_count
      FROM polls WHERE status = 'active' LIMIT 1
    `
  })

  const findPollOptions = SqlSchema.findAll({
    Request: Schema.Int,
    Result: OptionRow,
    execute: (pollId) =>
      sql`SELECT id, poll_id, label FROM poll_options WHERE poll_id = ${pollId} ORDER BY position`
  })

  const findOwnResponse = SqlSchema.findOneOption({
    Request: Schema.Struct({
      pollId: Schema.Int,
      participantId: Schema.String
    }),
    Result: Schema.Struct({
      option_id: Schema.NullOr(Schema.Int),
      text: Schema.NullOr(Schema.String)
    }),
    execute: ({ pollId, participantId }) =>
      sql`
      SELECT option_id, text FROM responses WHERE poll_id = ${pollId} AND participant_id = ${participantId}
    `
  })

  /** What every Participant snapshot shares: the revision and the Active Poll, read once. */
  const loadParticipantView = Effect.gen(function*() {
    const revision = yield* currentRevision

    const maybeActive = yield* findActivePoll(undefined)
    if (Option.isNone(maybeActive)) {
      return { revision, maybePoll: Option.none<Poll>() }
    }

    const options = yield* findPollOptions(maybeActive.value.id)

    return {
      revision,
      maybePoll: Option.some(toPoll(maybeActive.value, options))
    }
  })

  const readParticipantSnapshot = Effect.fnUntraced(
    function*(participantId: ParticipantId) {
      const { revision, maybePoll } = yield* loadParticipantView
      if (Option.isNone(maybePoll)) {
        return toParticipantSnapshot(maybePoll, {
          revision,
          maybeResponse: Option.none()
        })
      }

      const maybeResponse = yield* findOwnResponse({
        pollId: maybePoll.value.id,
        participantId
      })

      return toParticipantSnapshot(maybePoll, { revision, maybeResponse })
    },
    Effect.orDie
  )

  const getParticipantSnapshot = Effect.fn(
    "WorkshopRoom.getParticipantSnapshot"
  )(function*(participant: Participant) {
    yield* checkJoinCode(participant)

    return yield* readParticipantSnapshot(participant.id)
  })

  const findResponses = SqlSchema.findAll({
    Request: Schema.Int,
    Result: Schema.Struct({
      participant_id: Schema.String,
      option_id: Schema.NullOr(Schema.Int),
      text: Schema.NullOr(Schema.String)
    }),
    execute: (pollId) =>
      sql`SELECT participant_id, option_id, text FROM responses WHERE poll_id = ${pollId}`
  })

  const getParticipantSnapshots = Effect.fn(
    "WorkshopRoom.getParticipantSnapshots"
  )(function*(
    participantIds: Iterable<ParticipantId>
  ) {
    const ids = new Set(participantIds)
    yield* Effect.annotateCurrentSpan("workshop.participants", ids.size)

    const { revision, maybePoll } = yield* loadParticipantView
    const responses = Option.isNone(maybePoll) || ids.size === 0
      ? []
      : yield* findResponses(maybePoll.value.id)
    const responseOf = new Map(
      responses.map((row) => [row.participant_id, row])
    )

    return new Map(
      Array.map(Array.fromIterable(ids), (participantId) => {
        const maybeResponse = Option.fromUndefinedOr(
          responseOf.get(participantId)
        )

        return [
          participantId,
          toParticipantSnapshot(maybePoll, { revision, maybeResponse })
        ] as const
      })
    )
  }, Effect.orDie)

  const findPoll = SqlSchema.findOneOption({
    Request: Schema.Int,
    Result: PollRow,
    execute: (pollId) =>
      sql`
      SELECT id, presentation_id, kind, question, status, hidden_results, results_revealed,
        (SELECT COUNT(*) FROM responses WHERE responses.poll_id = polls.id) AS response_count
      FROM polls WHERE id = ${pollId}
    `
  })

  const loadPoll = Effect.fnUntraced(function*(pollId: PollId) {
    const maybeRow = yield* findPoll(pollId).pipe(Effect.orDie)
    if (Option.isNone(maybeRow)) {
      return yield* new PollNotFound({ message: "That Poll doesn't exist." })
    }

    const row = maybeRow.value
    yield* Effect.annotateCurrentSpan({
      [Telemetry.Attr.pollId]: row.id,
      [Telemetry.Attr.presentationId]: row.presentation_id,
      [Telemetry.Attr.pollKind]: row.kind,
      [Telemetry.Attr.pollStatus]: row.status
    })
    const options = yield* findPollOptions(pollId).pipe(Effect.orDie)

    return toPoll(row, options)
  })

  const reorderPolls = Effect.fn("WorkshopRoom.reorderPolls")(function*(input: {
    readonly presentationId: PresentationId
    readonly pollIds: ReadonlyArray<PollId>
  }) {
    return yield* Effect.gen(function*() {
      const presentation = yield* loadPresentation(input.presentationId)
      const current = new Set<number>(presentation.polls.map((poll) => poll.id))
      const requested = new Set<number>(input.pollIds)
      if (
        requested.size !== input.pollIds.length ||
        requested.size !== current.size ||
        input.pollIds.some((id) => !current.has(id))
      ) {
        return yield* new InvalidPoll({
          reason: InvalidPollReason.cases.PollOrderMismatch.make({})
        })
      }

      for (const [position, pollId] of input.pollIds.entries()) {
        yield* sql`UPDATE polls SET position = ${position} WHERE id = ${pollId}`
      }

      return yield* loadPresentation(input.presentationId)
    }).pipe(transaction)
  })

  const countResponses = (pollId: PollId) =>
    sql<
      { readonly count: number }
    >`SELECT COUNT(*) AS count FROM responses WHERE poll_id = ${pollId}`.pipe(
      Effect.map(([row]) => row?.count ?? 0)
    )

  const editPoll = Effect.fn("WorkshopRoom.editPoll")(function*(input: {
    readonly pollId: PollId
    readonly question: string
    readonly options: ReadonlyArray<string>
  }) {
    return yield* Effect.gen(function*() {
      const poll = yield* loadPoll(input.pollId)
      const { question, labels } = yield* validatePoll(poll.kind, input)

      const optionsChanged = labels.length !== poll.options.length ||
        labels.some((label, i) => label !== poll.options[i]!.label)
      if (optionsChanged && (yield* countResponses(poll.id)) > 0) {
        return yield* new PollHasResponses({
          message:
            "This Poll already has Responses, so its options can't change. Clear Responses first."
        })
      }

      const revision = yield* nextRevision
      yield* sql`UPDATE polls SET question = ${question}, revision = ${revision} WHERE id = ${poll.id}`
      for (const [position, label] of labels.entries()) {
        const maybeExisting = Array.get(poll.options, position)
        if (Option.isNone(maybeExisting)) {
          yield* sql`INSERT INTO poll_options (poll_id, position, label) VALUES (${poll.id}, ${position}, ${label})`
        } else {
          yield* sql`UPDATE poll_options SET label = ${label} WHERE id = ${maybeExisting.value.id}`
        }
      }
      for (const removed of poll.options.slice(labels.length)) {
        yield* sql`DELETE FROM poll_options WHERE id = ${removed.id}`
      }

      return yield* loadPoll(poll.id)
    }).pipe(transaction, Effect.tap(publishPollChanged))
  })

  const deletePoll = Effect.fn("WorkshopRoom.deletePoll")(
    function*(pollId: PollId) {
      const deleted = yield* Effect.gen(function*() {
        const poll = yield* loadPoll(pollId)

        yield* nextRevision
        yield* sql`DELETE FROM responses WHERE poll_id = ${pollId}`
        yield* sql`DELETE FROM hidden_entries WHERE poll_id = ${pollId}`
        yield* sql`DELETE FROM poll_options WHERE poll_id = ${pollId}`
        yield* sql`DELETE FROM polls WHERE id = ${pollId}`

        return poll
      }).pipe(transaction)

      yield* publishPollChanged(deleted)
    }
  )

  /** Counts a Poll status change in `workshop.poll.transitions`. */
  const recordTransition = Effect.fnUntraced(
    function*(from: PollStatus, to: PollStatus) {
      const actor = yield* Telemetry.CurrentActor
      yield* Telemetry.count(Telemetry.pollTransitions, { from, to, actor })
    }
  )

  const activatePoll = Effect.fn("WorkshopRoom.activatePoll")(
    function*(pollId: PollId) {
      const { activated, changed, from, maybeClosedPollId } = yield* Effect.gen(
        function*() {
          const poll = yield* loadPoll(pollId)
          if (poll.status === "active") {
            return {
              activated: poll,
              changed: [],
              from: poll.status,
              maybeClosedPollId: Option.none<number>()
            }
          }

          const maybePrevious = yield* findActivePoll(undefined).pipe(
            Effect.orDie
          )

          const revision = yield* nextRevision
          yield* sql`
        UPDATE polls SET status = 'closed', revision = ${revision} WHERE status = 'active'
      `.pipe(Effect.orDie)
          yield* sql`UPDATE polls SET status = 'active', revision = ${revision} WHERE id = ${pollId}`
            .pipe(Effect.orDie)

          const closed: Array<PollRef> = Option.match(maybePrevious, {
            onNone: () => [],
            onSome: (
              row
            ) => [{
              pollId: PollId.make(row.id),
              presentationId: PresentationId.make(row.presentation_id)
            }]
          })

          return {
            activated: withStatus(poll, "active"),
            changed: [...closed, {
              pollId: poll.id,
              presentationId: poll.presentationId
            }],
            from: poll.status,
            maybeClosedPollId: Option.map(maybePrevious, (row) => row.id)
          }
        }
      ).pipe(transaction)

      if (Array.isReadonlyArrayNonEmpty(changed)) {
        if (Option.isSome(maybeClosedPollId)) {
          yield* recordTransition("active", "closed")
        }
        yield* recordTransition(from, "active")
        yield* Effect.annotateCurrentSpan({
          [Telemetry.Attr.pollStatusFrom]: from,
          [Telemetry.Attr.pollStatusTo]: "active",
          [Telemetry.Attr.pollStatus]: "active"
        })
        yield* publish(WorkshopChange.ActivePollChanged({ polls: changed }))
      }

      return activated
    }
  )

  const closePoll = Effect.fn("WorkshopRoom.closePoll")(
    function*(pollId: PollId) {
      const poll = yield* loadPoll(pollId)
      if (poll.status !== "active") {
        return poll
      }

      yield* Effect.gen(function*() {
        const revision = yield* nextRevision
        yield* sql`UPDATE polls SET status = 'closed', revision = ${revision} WHERE id = ${pollId}`
          .pipe(Effect.orDie)
      }).pipe(transaction)

      yield* recordTransition("active", "closed")
      yield* Effect.annotateCurrentSpan({
        [Telemetry.Attr.pollStatusFrom]: "active",
        [Telemetry.Attr.pollStatusTo]: "closed",
        [Telemetry.Attr.pollStatus]: "closed"
      })
      yield* publish(
        WorkshopChange.ActivePollChanged({
          polls: [{ pollId: poll.id, presentationId: poll.presentationId }]
        })
      )

      return withStatus(poll, "closed")
    }
  )

  const clearResponses = Effect.fn("WorkshopRoom.clearResponses")(
    function*(pollId: PollId) {
      return yield* Effect.gen(function*() {
        const poll = yield* loadPoll(pollId)

        yield* sql`DELETE FROM responses WHERE poll_id = ${pollId}`
        yield* sql`DELETE FROM hidden_entries WHERE poll_id = ${pollId}`
        const revision = yield* nextRevision
        yield* sql`UPDATE polls SET revision = ${revision} WHERE id = ${pollId}`

        return yield* loadPoll(poll.id)
      }).pipe(transaction, Effect.tap(publishPollChanged))
    }
  )

  const hideEntry = Effect.fn("WorkshopRoom.hideEntry")(function*(input: {
    readonly pollId: PollId
    readonly text: string
  }) {
    const text = yield* normaliseEntry(input.text).pipe(
      Effect.mapError(
        () =>
          new InvalidPoll({
            reason: InvalidPollReason.cases.EntryLength.make({
              max: MAX_ENTRY_LENGTH
            })
          })
      )
    )

    const poll = yield* Effect.gen(function*() {
      const poll = yield* loadPoll(input.pollId)
      if (poll.kind !== "wordCloud") {
        return yield* new InvalidPoll({
          reason: InvalidPollReason.cases.NotWordCloud.make({})
        })
      }

      yield* sql`INSERT INTO hidden_entries (poll_id, text) VALUES (${poll.id}, ${text}) ON CONFLICT DO NOTHING`
      const revision = yield* nextRevision
      yield* sql`UPDATE polls SET revision = ${revision} WHERE id = ${poll.id}`

      return poll
    }).pipe(transaction)

    yield* publishResultsChanged(poll)

    return yield* getResults(poll.id)
  })

  const setHiddenResults = Effect.fn("WorkshopRoom.setHiddenResults")(
    function*(input: {
      readonly pollId: PollId
      readonly hiddenResults: boolean
    }) {
      return yield* Effect.gen(function*() {
        yield* loadPoll(input.pollId)

        const revision = yield* nextRevision
        yield* sql`
        UPDATE polls SET hidden_results = ${
          input.hiddenResults ? 1 : 0
        }, results_revealed = 0, revision = ${revision}
        WHERE id = ${input.pollId}
      `

        return yield* loadPoll(input.pollId)
      }).pipe(transaction, Effect.tap(publishResultsChanged))
    }
  )

  /** Only hidden results can be revealed: revealing shown or already revealed results changes nothing. */
  const revealResults = Effect.fn("WorkshopRoom.revealResults")(
    function*(pollId: PollId) {
      const { poll, revealed } = yield* Effect.gen(function*() {
        const poll = yield* loadPoll(pollId)
        if (poll.resultsVisibility !== "hidden") {
          return { poll, revealed: false }
        }

        const revision = yield* nextRevision
        yield* sql`UPDATE polls SET results_revealed = 1, revision = ${revision} WHERE id = ${pollId}`
        const revealedPoll = yield* loadPoll(pollId)

        return { poll: revealedPoll, revealed: true }
      }).pipe(transaction)

      if (revealed) {
        yield* publishResultsChanged(poll)
      }

      return poll
    }
  )

  const findRevision = SqlSchema.findOne({
    Request: Schema.Int,
    Result: Schema.Struct({ revision: Schema.Int }),
    execute: (pollId) => sql`SELECT revision FROM polls WHERE id = ${pollId}`
  })

  const findCounts = SqlSchema.findAll({
    Request: Schema.Int,
    Result: Schema.Struct({ option_id: Schema.Int, count: Schema.Int }),
    execute: (pollId) =>
      sql`
      SELECT option_id, COUNT(*) AS count FROM responses
      WHERE poll_id = ${pollId} AND option_id IS NOT NULL
      GROUP BY option_id
    `
  })

  const findEntryCounts = SqlSchema.findAll({
    Request: Schema.Int,
    Result: Schema.Struct({ text: Schema.String, count: Schema.Int }),
    execute: (pollId) =>
      sql`
      SELECT text, COUNT(*) AS count FROM responses
      WHERE poll_id = ${pollId} AND text IS NOT NULL
        AND text NOT IN (SELECT text FROM hidden_entries WHERE poll_id = ${pollId})
      GROUP BY text
      ORDER BY count DESC, text
    `
  })

  const getResults = Effect.fn("WorkshopRoom.getResults")(
    function*(pollId: PollId) {
      yield* Effect.annotateCurrentSpan(Telemetry.Attr.pollId, pollId)
      const poll = yield* loadPoll(pollId)
      const [{ revision }, counts, entryCounts] = yield* Effect.all([
        findRevision(pollId),
        findCounts(pollId),
        poll.kind === "wordCloud" ? findEntryCounts(pollId) : Effect.succeed([])
      ]).pipe(Effect.orDie)

      const countByOption = new Map(
        counts.map((row) => [row.option_id, row.count])
      )
      const hidden = poll.resultsVisibility === "hidden"
      const options = poll.options.map((option) =>
        OptionResult.make({
          id: option.id,
          label: option.label,
          ...(hidden ? {} : { count: countByOption.get(option.id) ?? 0 })
        })
      )

      return ResultsSnapshot.make({
        pollId: poll.id,
        status: poll.status,
        kind: poll.kind,
        question: poll.question,
        hidden,
        options,
        entries: hidden ? [] : entryCounts.map((row) => EntryResult.make(row)),
        total: poll.responseCount,
        revision
      })
    }
  )

  const respond = Effect.fn("WorkshopRoom.respond")(function*(input: {
    readonly participant: Participant
    readonly pollId: PollId
    readonly response: ResponseInput
  }) {
    const participantId = input.participant.id
    yield* Effect.annotateCurrentSpan({
      [Telemetry.Attr.responseKind]: "optionId" in input.response
        ? "option"
        : "entry",
      ...("text" in input.response
        ? { [Telemetry.Attr.entryLength]: input.response.text.length }
        : {})
    })

    const { answered, replaced } = yield* Effect.gen(function*() {
      yield* checkJoinCode(input.participant)

      const maybeRemoved = yield* findRemoved(participantId).pipe(Effect.orDie)
      if (Option.isSome(maybeRemoved)) {
        return yield* new ParticipantRemoved({
          message:
            "A Facilitator removed you from this Workshop, so your Response wasn't counted."
        })
      }

      const poll = yield* loadPoll(input.pollId)
      if (poll.status !== "active") {
        return yield* new PollNotActive({
          message: "This Poll has closed, so your Response wasn't counted."
        })
      }

      const { optionId, text } = toResponseColumns(
        yield* validateResponse(poll, input.response)
      )
      const now = yield* Clock.currentTimeMillis
      const maybeExisting = yield* findOwnResponse({
        pollId: input.pollId,
        participantId
      }).pipe(Effect.orDie)

      yield* sql`
        INSERT INTO responses (poll_id, participant_id, option_id, text, updated_at)
        VALUES (${input.pollId}, ${participantId}, ${optionId}, ${text}, ${now})
        ON CONFLICT (poll_id, participant_id) DO UPDATE SET
          option_id = excluded.option_id, text = excluded.text, updated_at = excluded.updated_at
      `.pipe(Effect.orDie)
      const revision = yield* nextRevision
      yield* sql`UPDATE polls SET revision = ${revision} WHERE id = ${input.pollId}`
        .pipe(Effect.orDie)

      return { answered: poll, replaced: Option.isSome(maybeExisting) }
    }).pipe(
      transaction,
      Effect.tapError((error) =>
        Telemetry.count(Telemetry.responses, {
          "poll.kind": "unknown",
          outcome: error._tag,
          replaced: "false"
        })
      )
    )

    yield* Effect.annotateCurrentSpan(Telemetry.Attr.responseReplaced, replaced)
    yield* Telemetry.count(Telemetry.responses, {
      "poll.kind": answered.kind,
      outcome: "stored",
      replaced: String(replaced)
    })
    yield* publish(
      WorkshopChange.ResponseChanged({
        poll: { pollId: answered.id, presentationId: answered.presentationId },
        participantId
      })
    )

    return yield* readParticipantSnapshot(participantId)
  })

  const findRemoved = SqlSchema.findOneOption({
    Request: Schema.String,
    Result: Schema.Struct({ participant_id: Schema.String }),
    execute: (participantId) =>
      sql`SELECT participant_id FROM removed_participants WHERE participant_id = ${participantId}`
  })

  const findParticipants = SqlSchema.findAll({
    Request: Schema.Void,
    Result: Schema.Struct({
      participant_id: Schema.String,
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
  })

  const listParticipants = findParticipants(undefined).pipe(
    Effect.orDie,
    Effect.map((rows) =>
      rows.map((row) =>
        ParticipantSummary.make({
          id: ParticipantId.make(row.participant_id),
          responseCount: row.response_count,
          lastActiveAt: row.last_active_at
        })
      )
    ),
    Effect.withSpan("WorkshopRoom.listParticipants")
  )

  const removeParticipant = Effect.fn("WorkshopRoom.removeParticipant")(
    function*(participantId: ParticipantId) {
      yield* Effect.annotateCurrentSpan(
        Telemetry.Attr.participantId,
        participantId
      )

      const changed = yield* Effect.gen(function*() {
        const now = yield* Clock.currentTimeMillis
        yield* sql`
        INSERT INTO removed_participants (participant_id, removed_at) VALUES (${participantId}, ${now})
        ON CONFLICT DO NOTHING
      `

        const deleted = yield* sql<{ readonly poll_id: number }>`
        DELETE FROM responses WHERE participant_id = ${participantId} RETURNING poll_id
      `
        if (Array.isReadonlyArrayEmpty(deleted)) {
          return []
        }

        const revision = yield* nextRevision

        return yield* Effect.forEach(deleted, (row) =>
          Effect.gen(function*() {
            yield* sql`UPDATE polls SET revision = ${revision} WHERE id = ${row.poll_id}`

            return yield* loadPoll(PollId.make(row.poll_id)).pipe(Effect.orDie)
          }))
      }).pipe(transaction)

      yield* Effect.annotateCurrentSpan(
        "workshop.participant.removed_responses",
        changed.length
      )
      // The Active Poll's change also reaches the removed Participant, whose Response is gone.
      yield* Effect.forEach(changed, publishPollChanged, { discard: true })
    }
  )

  const getPresenterSnapshot = Effect.fn("WorkshopRoom.getPresenterSnapshot")(
    function*(
      presentationId: PresentationId
    ) {
      const maybePresentation = yield* findPresentation(presentationId).pipe(
        Effect.orDie
      )
      if (Option.isNone(maybePresentation)) {
        return yield* new PresentationNotFound({
          message: "That Presentation doesn't exist."
        })
      }

      const revision = yield* currentRevision
      const joinCode = yield* currentJoinCode
      const maybeActive = yield* findActivePoll(undefined).pipe(Effect.orDie)
      const activePoll = Option.isSome(maybeActive) &&
          maybeActive.value.presentation_id === presentationId
        ? yield* getResults(PollId.make(maybeActive.value.id)).pipe(
          Effect.orDie
        )
        : null

      return PresenterSnapshot.make({
        presentationId,
        joinCode: joinCode.code,
        activePoll,
        revision
      })
    }
  )

  return WorkshopRoom.of({
    listPresentations,
    createPresentation,
    renamePresentation,
    deletePresentation,
    addMultipleChoicePoll,
    addWordCloudPoll,
    reorderPolls,
    editPoll,
    deletePoll,
    activatePoll,
    closePoll,
    clearResponses,
    hideEntry,
    setHiddenResults,
    revealResults,
    getResults,
    respond,
    listParticipants,
    removeParticipant,
    getParticipantSnapshot,
    getParticipantSnapshots,
    getJoinCode: Effect.map(currentJoinCode, ({ code }) => code),
    verifyJoinCode,
    changeJoinCode,
    getPresenterSnapshot,
    onChange
  })
})

export const WorkshopRoomLayer = Layer.effect(WorkshopRoom, make).pipe(
  Layer.provide(Digest.layerWebCrypto)
)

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
  kind: PollKind,
  question: Schema.String,
  status: Schema.Literals(["draft", "active", "closed"]),
  response_count: Schema.Int,
  hidden_results: Schema.Int,
  results_revealed: Schema.Int
})

const OptionRow = Schema.Struct({
  id: Schema.Int,
  poll_id: Schema.Int,
  label: Schema.String
})

function toPoll(
  row: typeof PollRow.Type,
  options: ReadonlyArray<typeof OptionRow.Type>
): Poll {
  return Poll.make({
    id: PollId.make(row.id),
    presentationId: PresentationId.make(row.presentation_id),
    kind: row.kind,
    question: row.question,
    status: row.status,
    responseCount: row.response_count,
    resultsVisibility: toResultsVisibility(row),
    options: options.map((option) =>
      PollOption.make({ id: PollOptionId.make(option.id), label: option.label })
    )
  })
}

/** Stored as two flags; Hidden Results off means shown, whatever the revealed flag says. */
function toResultsVisibility(row: typeof PollRow.Type): ResultsVisibility {
  if (row.hidden_results === 0) {
    return "shown"
  } else {
    return row.results_revealed === 0 ? "hidden" : "revealed"
  }
}

/** A valid Response as its `responses` columns: an option id or an entry, the other null. */
function toResponseColumns(response: ValidResponse): {
  readonly optionId: number | null
  readonly text: string | null
} {
  return ValidResponse.$match(response, {
    Choice: ({ optionId }) => ({ optionId, text: null }),
    Entry: ({ text }) => ({ optionId: null, text })
  })
}

function toParticipantSnapshot(
  maybePoll: Option.Option<Poll>,
  {
    revision,
    maybeResponse
  }: {
    readonly revision: number
    readonly maybeResponse: Option.Option<
      { readonly option_id: number | null; readonly text: string | null }
    >
  }
): ParticipantSnapshot {
  if (Option.isNone(maybePoll)) {
    return ParticipantSnapshot.make({
      activePoll: null,
      response: null,
      revision
    })
  }

  const poll = maybePoll.value

  return ParticipantSnapshot.make({
    activePoll: ParticipantPoll.make({
      id: poll.id,
      kind: poll.kind,
      question: poll.question,
      options: poll.options
    }),
    response: Option.match(maybeResponse, {
      onNone: () => null,
      onSome: (row) =>
        ParticipantResponse.make({
          pollId: poll.id,
          optionId: row.option_id === null
            ? null
            : PollOptionId.make(row.option_id),
          text: row.text
        })
    }),
    revision
  })
}

const encoder = new TextEncoder()

function groupBy<A, K>(
  items: ReadonlyArray<A>,
  key: (item: A) => K
): Map<K, Array<A>> {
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

function withStatus(poll: Poll, status: PollStatus): Poll {
  return Poll.make({
    id: poll.id,
    presentationId: poll.presentationId,
    kind: poll.kind,
    question: poll.question,
    options: poll.options,
    status,
    responseCount: poll.responseCount,
    resultsVisibility: poll.resultsVisibility
  })
}
