import {
  EntryResult,
  InvalidJoinCode,
  InvalidPoll,
  InvalidPollReason,
  type InvalidPresentation,
  type InvalidResponse,
  JoinCodeChanged,
  type JoinCodeVersion,
  MAX_ENTRY_LENGTH,
  OptionResult,
  type Participant,
  type ParticipantId,
  ParticipantPoll,
  ParticipantRemoved,
  type ParticipantResponse,
  ParticipantSnapshot,
  type ParticipantSummary,
  Poll,
  PollHasResponses,
  type PollId,
  type PollKind,
  PollNotActive,
  PollNotFound,
  type PollStatus,
  Presentation,
  type PresentationId,
  PresentationNotFound,
  PresenterSnapshot,
  type ResponseInput,
  ResultsSnapshot,
  type RunningTimer
} from "@workshop/domain"
import {
  Array,
  Clock,
  Context,
  Effect,
  Layer,
  Option,
  Redacted,
  type Scope
} from "effect"
import { Digest, Mac } from "effect/crypto"
import { Migrator } from "effect/sql"
import { migrations } from "./migrations/index.ts"
import {
  JoinCodes,
  Participants,
  Polls,
  Presentations,
  RepositoriesLayer,
  Responses
} from "./repositories/index.ts"
import {
  type PollRef,
  RoomChanges,
  RoomChangesLayer,
  WorkshopChange
} from "./RoomChanges.ts"
import * as Telemetry from "./Telemetry.ts"
import { WorkshopConfig } from "./WorkshopConfig.ts"
import {
  normaliseEntry,
  validateJoinCode,
  validatePoll,
  validateQuestion,
  validateResponse,
  validateTitle
} from "./WorkshopRoomValidation.ts"

export class WorkshopRoom extends Context.Service<
  WorkshopRoom,
  {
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
    readonly deletePresentation: (
      presentationId: PresentationId
    ) => Effect.Effect<void, PresentationNotFound>
    readonly addMultipleChoicePoll: (input: {
      readonly presentationId: PresentationId
      readonly question: string
      readonly options: ReadonlyArray<string>
    }) => Effect.Effect<Poll, InvalidPoll | PresentationNotFound>
    readonly addWordCloudPoll: (input: {
      readonly presentationId: PresentationId
      readonly question: string
    }) => Effect.Effect<Poll, InvalidPoll | PresentationNotFound>
    readonly reorderPolls: (input: {
      readonly presentationId: PresentationId
      readonly pollIds: ReadonlyArray<PollId>
    }) => Effect.Effect<Presentation, InvalidPoll | PresentationNotFound>
    /** Options keep their ids by position. */
    readonly editPoll: (input: {
      readonly pollId: PollId
      readonly question: string
      readonly options: ReadonlyArray<string>
    }) => Effect.Effect<Poll, InvalidPoll | PollHasResponses | PollNotFound>
    readonly deletePoll: (pollId: PollId) => Effect.Effect<void, PollNotFound>
    readonly activatePoll: (pollId: PollId) => Effect.Effect<Poll, PollNotFound>
    /**
     * Activates the Poll, or keeps it active, with a timer that closes it at
     * `timer.closesAt`. Participants can't respond after then.
     */
    readonly startTimer: (input: {
      readonly pollId: PollId
      readonly timer: RunningTimer
    }) => Effect.Effect<Poll, PollNotFound>
    /** Closing the Poll stops its timer. */
    readonly closePoll: (pollId: PollId) => Effect.Effect<Poll, PollNotFound>
    /**
     * Closes the Poll only if the timer that closes at `closesAt` is still
     * running on it. A Facilitator who closed, reopened or restarted the Poll
     * since has stopped that timer, so it does nothing.
     */
    readonly closeTimedPoll: (input: {
      readonly pollId: PollId
      readonly closesAt: number
    }) => Effect.Effect<void, PollNotFound>
    readonly clearResponses: (
      pollId: PollId
    ) => Effect.Effect<Poll, PollNotFound>
    readonly hideEntry: (input: {
      readonly pollId: PollId
      readonly text: string
    }) => Effect.Effect<ResultsSnapshot, InvalidPoll | PollNotFound>
    /** Turning it on hides the results again even if they were revealed. */
    readonly setHiddenResults: (input: {
      readonly pollId: PollId
      readonly hiddenResults: boolean
    }) => Effect.Effect<Poll, PollNotFound>
    readonly revealResults: (
      pollId: PollId
    ) => Effect.Effect<Poll, PollNotFound>
    readonly getResults: (
      pollId: PollId
    ) => Effect.Effect<ResultsSnapshot, PollNotFound>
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
    readonly listParticipants: Effect.Effect<ReadonlyArray<ParticipantSummary>>
    /** Refuses their Responses from now on, even while their cookie is valid. */
    readonly removeParticipant: (
      participantId: ParticipantId
    ) => Effect.Effect<void>
    readonly getParticipantSnapshot: (
      participant: Participant
    ) => Effect.Effect<ParticipantSnapshot, JoinCodeChanged>
    /** Doesn't check the Join Code: live streams are ended when it changes. */
    readonly getParticipantSnapshots: (
      participantIds: Iterable<ParticipantId>
    ) => Effect.Effect<ReadonlyMap<ParticipantId, ParticipantSnapshot>>
    readonly getJoinCode: Effect.Effect<string>
    readonly verifyJoinCode: (
      joinCode: string
    ) => Effect.Effect<JoinCodeVersion, InvalidJoinCode>
    /** Signs every Participant out, even when the code is the same. */
    readonly changeJoinCode: (
      joinCode: string
    ) => Effect.Effect<void, InvalidJoinCode>
    readonly getPresenterSnapshot: (
      presentationId: PresentationId
    ) => Effect.Effect<PresenterSnapshot, PresentationNotFound>
    /**
     * The listener runs in the fiber that made the change, right after the
     * commit, so it sees that request's context (its span, its event).
     */
    readonly onChange: (
      listener: (change: WorkshopChange) => Effect.Effect<void>
    ) => Effect.Effect<void, never, Scope.Scope>
  }
>()("workshop/WorkshopRoom") {}

// The rules of the room. Storage is in `repositories/`; revisions and change
// notifications are in `RoomChanges`, recorded inside each write's transaction.
export const make = Effect.gen(function*() {
  const config = yield* WorkshopConfig
  const digest = yield* Digest.Digest
  const changes = yield* RoomChanges
  const presentations = yield* Presentations
  const polls = yield* Polls
  const responses = yield* Responses
  const participants = yield* Participants
  const joinCodes = yield* JoinCodes
  const { transaction, record } = changes

  yield* Migrator.make({})({ loader: Migrator.fromRecord(migrations) }).pipe(
    Effect.orDie
  )
  yield* joinCodes.seed(
    yield* validateJoinCode(Redacted.value(config.joinCode)).pipe(Effect.orDie)
  )

  const ensurePresentation = Effect.fnUntraced(
    function*(presentationId: PresentationId) {
      const maybePresentation = yield* presentations.find(presentationId)
      if (Option.isNone(maybePresentation)) {
        return yield* new PresentationNotFound({
          message: "That Presentation doesn't exist."
        })
      }

      return maybePresentation.value
    }
  )

  const loadPresentation = Effect.fnUntraced(
    function*(presentationId: PresentationId) {
      const presentation = yield* ensurePresentation(presentationId)

      return Presentation.make({
        ...presentation,
        polls: yield* polls.listByPresentation(presentationId)
      })
    }
  )

  const loadPoll = Effect.fnUntraced(function*(pollId: PollId) {
    const maybePoll = yield* polls.find(pollId)
    if (Option.isNone(maybePoll)) {
      return yield* new PollNotFound({ message: "That Poll doesn't exist." })
    }

    const poll = maybePoll.value
    yield* Effect.annotateCurrentSpan({
      [Telemetry.Attr.pollId]: poll.id,
      [Telemetry.Attr.presentationId]: poll.presentationId,
      [Telemetry.Attr.pollKind]: poll.kind,
      [Telemetry.Attr.pollStatus]: poll.status
    })

    return poll
  })

  const pollChanged = (poll: Poll) =>
    record(
      WorkshopChange.PollChanged({
        poll: pollRef(poll),
        notifiesParticipants: poll.status === "active"
      })
    )

  /** Only results views show Hidden Results, so Participants aren't told. */
  const resultsChanged = (poll: Poll) =>
    record(
      WorkshopChange.PollChanged({
        poll: pollRef(poll),
        notifiesParticipants: false
      })
    )

  const recordTransition = Effect.fnUntraced(
    function*(from: PollStatus, to: PollStatus) {
      const actor = yield* Telemetry.CurrentActor
      yield* Telemetry.count(Telemetry.pollTransitions, { from, to, actor })
      yield* Effect.annotateCurrentSpan({
        [Telemetry.Attr.pollStatusFrom]: from,
        [Telemetry.Attr.pollStatusTo]: to,
        [Telemetry.Attr.pollStatus]: to
      })
    }
  )

  // Join Code

  const checkJoinCode = Effect.fnUntraced(function*(participant: Participant) {
    const { version } = yield* joinCodes.current
    if (participant.joinCodeVersion !== version) {
      return yield* new JoinCodeChanged({
        message:
          "The Join Code has changed. Scan the QR code on the screen again."
      })
    }
  })

  const verifyJoinCode = Effect.fn("WorkshopRoom.verifyJoinCode")(
    function*(joinCode: string) {
      const current = yield* joinCodes.current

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

      const version = yield* transaction(Effect.gen(function*() {
        const version = yield* joinCodes.replace(joinCode)
        yield* record(WorkshopChange.JoinCodeChanged())
        return version
      }))

      yield* Effect.annotateCurrentSpan(Telemetry.Attr.joinCodeVersion, version)
    }
  )

  // Presentations

  const listPresentations = Effect.gen(function*() {
    const [records, allPolls] = yield* Effect.all([
      presentations.list,
      polls.list
    ])
    const pollsByPresentation = Array.groupBy(
      allPolls,
      (poll) => String(poll.presentationId)
    )

    return records.map((presentation) =>
      Presentation.make({
        ...presentation,
        polls: pollsByPresentation[String(presentation.id)] ?? []
      })
    )
  }).pipe(Effect.withSpan("WorkshopRoom.listPresentations"))

  const createPresentation = Effect.fn("WorkshopRoom.createPresentation")(
    function*(input: { readonly title: string }) {
      const title = yield* validateTitle(input.title)
      const presentation = yield* presentations.insert(title)
      yield* Effect.annotateCurrentSpan(
        Telemetry.Attr.presentationId,
        presentation.id
      )

      return Presentation.make({ ...presentation, polls: [] })
    }
  )

  const renamePresentation = Effect.fn("WorkshopRoom.renamePresentation")(
    function*(input: {
      readonly presentationId: PresentationId
      readonly title: string
    }) {
      const title = yield* validateTitle(input.title)
      yield* ensurePresentation(input.presentationId)
      yield* presentations.rename(input.presentationId, title)

      return yield* loadPresentation(input.presentationId)
    }
  )

  const deletePresentation = Effect.fn("WorkshopRoom.deletePresentation")(
    function*(presentationId: PresentationId) {
      yield* transaction(Effect.gen(function*() {
        const presentation = yield* loadPresentation(presentationId)
        const maybeActive = yield* polls.findActive

        for (const poll of presentation.polls) {
          yield* responses.removeForPoll(poll.id)
          yield* polls.remove(poll.id)
        }
        yield* presentations.remove(presentationId)

        // Ends its Presenter stream and its Polls' results streams, even when
        // it held no Polls.
        yield* record(
          WorkshopChange.PresentationDeleted({
            presentationId,
            pollIds: presentation.polls.map((poll) => poll.id)
          })
        )
        if (
          Option.isSome(maybeActive) &&
          maybeActive.value.presentationId === presentationId
        ) {
          yield* pollChanged(maybeActive.value)
        }
      }))
    }
  )

  // Polls

  const addPoll = (input: {
    readonly presentationId: PresentationId
    readonly kind: PollKind
    readonly question: string
    readonly labels: ReadonlyArray<string>
  }) =>
    transaction(
      Effect.andThen(
        ensurePresentation(input.presentationId),
        polls.insert(input)
      )
    )

  const addMultipleChoicePoll = Effect.fn("WorkshopRoom.addMultipleChoicePoll")(
    function*(input: {
      readonly presentationId: PresentationId
      readonly question: string
      readonly options: ReadonlyArray<string>
    }) {
      const { question, labels } = yield* validatePoll("multipleChoice", input)

      return yield* addPoll({
        presentationId: input.presentationId,
        kind: "multipleChoice",
        question,
        labels
      })
    }
  )

  const addWordCloudPoll = Effect.fn("WorkshopRoom.addWordCloudPoll")(
    function*(input: {
      readonly presentationId: PresentationId
      readonly question: string
    }) {
      const question = yield* validateQuestion(input.question)

      return yield* addPoll({
        presentationId: input.presentationId,
        kind: "wordCloud",
        question,
        labels: []
      })
    }
  )

  const reorderPolls = Effect.fn("WorkshopRoom.reorderPolls")(function*(input: {
    readonly presentationId: PresentationId
    readonly pollIds: ReadonlyArray<PollId>
  }) {
    return yield* transaction(Effect.gen(function*() {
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

      yield* polls.setPositions(input.pollIds)

      return yield* loadPresentation(input.presentationId)
    }))
  })

  const editPoll = Effect.fn("WorkshopRoom.editPoll")(function*(input: {
    readonly pollId: PollId
    readonly question: string
    readonly options: ReadonlyArray<string>
  }) {
    return yield* transaction(Effect.gen(function*() {
      const poll = yield* loadPoll(input.pollId)
      const { question, labels } = yield* validatePoll(poll.kind, input)

      const optionsChanged = labels.length !== poll.options.length ||
        labels.some((label, i) => label !== poll.options[i]!.label)
      if (optionsChanged && (yield* responses.count(poll.id)) > 0) {
        return yield* new PollHasResponses({
          message:
            "This Poll already has Responses, so its options can't change. Clear Responses first."
        })
      }

      yield* polls.update(poll, { question, labels })
      yield* pollChanged(poll)

      return yield* loadPoll(poll.id)
    }))
  })

  const deletePoll = Effect.fn("WorkshopRoom.deletePoll")(
    function*(pollId: PollId) {
      yield* transaction(Effect.gen(function*() {
        const poll = yield* loadPoll(pollId)

        yield* responses.removeForPoll(pollId)
        yield* polls.remove(pollId)
        yield* record(
          WorkshopChange.PollDeleted({
            poll: pollRef(poll),
            notifiesParticipants: poll.status === "active"
          })
        )
      }))
    }
  )

  // A timer also applies to an already active Poll.
  const activate = Effect.fnUntraced(
    function*(pollId: PollId, timer: RunningTimer | null) {
      const { poll, maybeClosed } = yield* transaction(Effect.gen(function*() {
        const poll = yield* loadPoll(pollId)
        if (poll.status === "active") {
          if (timer !== null) {
            yield* polls.setTimer(pollId, timer)
            yield* record(
              WorkshopChange.ActivePollChanged({ polls: [pollRef(poll)] })
            )
          }
          return { poll, maybeClosed: Option.none<Option.Option<Poll>>() }
        }

        const maybePrevious = yield* polls.findActive
        if (Option.isSome(maybePrevious)) {
          yield* polls.setStatus(maybePrevious.value.id, "closed")
        }
        yield* polls.setStatus(pollId, "active")
        if (timer !== null) {
          yield* polls.setTimer(pollId, timer)
        }
        yield* record(
          WorkshopChange.ActivePollChanged({
            polls: [...Option.toArray(maybePrevious), poll].map(pollRef)
          })
        )

        return { poll, maybeClosed: Option.some(maybePrevious) }
      }))

      if (Option.isSome(maybeClosed)) {
        if (Option.isSome(maybeClosed.value)) {
          yield* recordTransition("active", "closed")
        }
        yield* recordTransition(poll.status, "active")
      }

      return Poll.make({
        ...poll,
        status: "active",
        timer: timer ?? poll.timer
      })
    }
  )

  const activatePoll = Effect.fn("WorkshopRoom.activatePoll")(
    function*(pollId: PollId) {
      return yield* activate(pollId, null)
    }
  )

  const startTimer = Effect.fn("WorkshopRoom.startTimer")(
    function*(
      input: { readonly pollId: PollId; readonly timer: RunningTimer }
    ) {
      yield* Effect.annotateCurrentSpan({
        [Telemetry.Attr.pollId]: input.pollId,
        [Telemetry.Attr.timedPollSeconds]: input.timer.seconds
      })
      return yield* activate(input.pollId, input.timer)
    }
  )

  const close = Effect.fnUntraced(
    function*(pollId: PollId, maybeClosesAt: Option.Option<number>) {
      const { poll, closed } = yield* transaction(Effect.gen(function*() {
        const poll = yield* loadPoll(pollId)
        if (
          poll.status !== "active" ||
          (Option.isSome(maybeClosesAt) &&
            poll.timer?.closesAt !== maybeClosesAt.value)
        ) {
          return { poll, closed: false }
        }

        yield* polls.setStatus(pollId, "closed")
        yield* record(
          WorkshopChange.ActivePollChanged({ polls: [pollRef(poll)] })
        )

        return { poll, closed: true }
      }))

      if (!closed) {
        return poll
      }
      yield* recordTransition("active", "closed")

      return Poll.make({ ...poll, status: "closed", timer: null })
    }
  )

  const closePoll = Effect.fn("WorkshopRoom.closePoll")(
    function*(pollId: PollId) {
      return yield* close(pollId, Option.none())
    }
  )

  const closeTimedPoll = Effect.fn("WorkshopRoom.closeTimedPoll")(
    function*(input: { readonly pollId: PollId; readonly closesAt: number }) {
      yield* Effect.annotateCurrentSpan(Telemetry.Attr.pollId, input.pollId)
      yield* close(input.pollId, Option.some(input.closesAt))
    }
  )

  const clearResponses = Effect.fn("WorkshopRoom.clearResponses")(
    function*(pollId: PollId) {
      return yield* transaction(Effect.gen(function*() {
        const poll = yield* loadPoll(pollId)

        yield* responses.removeForPoll(pollId)
        yield* polls.clearHiddenEntries(pollId)
        yield* pollChanged(poll)

        return yield* loadPoll(pollId)
      }))
    }
  )

  // Results

  const hideEntry = Effect.fn("WorkshopRoom.hideEntry")(function*(input: {
    readonly pollId: PollId
    readonly text: string
  }) {
    const text = yield* normaliseEntry(input.text).pipe(
      Effect.mapError(() =>
        new InvalidPoll({
          reason: InvalidPollReason.cases.EntryLength.make({
            max: MAX_ENTRY_LENGTH
          })
        })
      )
    )

    yield* transaction(Effect.gen(function*() {
      const poll = yield* loadPoll(input.pollId)
      if (poll.kind !== "wordCloud") {
        return yield* new InvalidPoll({
          reason: InvalidPollReason.cases.NotWordCloud.make({})
        })
      }

      yield* polls.hideEntry(poll.id, text)
      yield* resultsChanged(poll)
    }))

    return yield* getResults(input.pollId)
  })

  const setHiddenResults = Effect.fn("WorkshopRoom.setHiddenResults")(
    function*(input: {
      readonly pollId: PollId
      readonly hiddenResults: boolean
    }) {
      return yield* transaction(Effect.gen(function*() {
        yield* loadPoll(input.pollId)
        yield* polls.setHiddenResults(input.pollId, input.hiddenResults)
        const poll = yield* loadPoll(input.pollId)
        yield* resultsChanged(poll)

        return poll
      }))
    }
  )

  const revealResults = Effect.fn("WorkshopRoom.revealResults")(
    function*(pollId: PollId) {
      return yield* transaction(Effect.gen(function*() {
        const poll = yield* loadPoll(pollId)
        if (poll.resultsVisibility !== "hidden") {
          return poll
        }

        yield* polls.revealResults(pollId)
        yield* resultsChanged(poll)

        return yield* loadPoll(pollId)
      }))
    }
  )

  const getResults = Effect.fn("WorkshopRoom.getResults")(
    function*(pollId: PollId) {
      yield* Effect.annotateCurrentSpan(Telemetry.Attr.pollId, pollId)
      const poll = yield* loadPoll(pollId)
      const [revision, counts, entries] = yield* Effect.all([
        changes.pollRevision(pollId),
        responses.optionCounts(pollId),
        poll.kind === "wordCloud"
          ? responses.entryCounts(pollId)
          : Effect.succeed([])
      ])

      const hidden = poll.resultsVisibility === "hidden"

      return ResultsSnapshot.make({
        pollId: poll.id,
        status: poll.status,
        kind: poll.kind,
        question: poll.question,
        hidden,
        options: poll.options.map((option) =>
          OptionResult.make({
            id: option.id,
            label: option.label,
            ...(hidden ? {} : { count: counts.get(option.id) ?? 0 })
          })
        ),
        entries: hidden
          ? []
          : entries.map((entry) => EntryResult.make(entry)),
        total: poll.responseCount,
        timer: poll.timer,
        revision
      })
    }
  )

  // Participants

  const participantView = Effect.all({
    revision: changes.currentRevision,
    maybePoll: polls.findActive
  })

  const readParticipantSnapshot = Effect.fnUntraced(
    function*(participantId: ParticipantId) {
      const { revision, maybePoll } = yield* participantView
      const maybeResponse = Option.isNone(maybePoll)
        ? Option.none<ParticipantResponse>()
        : yield* responses.find(maybePoll.value.id, participantId)

      return toParticipantSnapshot(maybePoll, revision, maybeResponse)
    }
  )

  const getParticipantSnapshot = Effect.fn(
    "WorkshopRoom.getParticipantSnapshot"
  )(function*(participant: Participant) {
    yield* checkJoinCode(participant)

    return yield* readParticipantSnapshot(participant.id)
  })

  const getParticipantSnapshots = Effect.fn(
    "WorkshopRoom.getParticipantSnapshots"
  )(function*(participantIds: Iterable<ParticipantId>) {
    const ids = new Set(participantIds)
    yield* Effect.annotateCurrentSpan("workshop.participants", ids.size)

    const { revision, maybePoll } = yield* participantView
    const responseOf = Option.isNone(maybePoll) || ids.size === 0
      ? new Map<ParticipantId, ParticipantResponse>()
      : yield* responses.listForPoll(maybePoll.value.id)

    return new Map(
      Array.map(Array.fromIterable(ids), (participantId) =>
        [
          participantId,
          toParticipantSnapshot(
            maybePoll,
            revision,
            Option.fromUndefinedOr(responseOf.get(participantId))
          )
        ] as const)
    )
  })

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

    const { answered, replaced, snapshot } = yield* transaction(
      Effect.gen(function*() {
        yield* checkJoinCode(input.participant)
        if (yield* participants.isRemoved(participantId)) {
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
        // The timer closes the Poll a moment after its time is up.
        if (
          poll.timer !== null &&
          (yield* Clock.currentTimeMillis) >= poll.timer.closesAt
        ) {
          return yield* new PollNotActive({
            message: "Time's up on this Poll, so your Response wasn't counted."
          })
        }

        const response = yield* validateResponse(poll, input.response)
        const maybeExisting = yield* responses.find(poll.id, participantId)
        yield* responses.upsert({
          pollId: poll.id,
          participantId,
          response,
          at: yield* Clock.currentTimeMillis
        })
        yield* record(
          WorkshopChange.ResponseChanged({ poll: pollRef(poll), participantId })
        )

        return {
          answered: poll,
          replaced: Option.isSome(maybeExisting),
          // Read in the transaction, so its revision includes this vote even
          // if a listener changes another Poll after the commit.
          snapshot: yield* readParticipantSnapshot(participantId)
        }
      })
    ).pipe(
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

    return snapshot
  })

  const removeParticipant = Effect.fn("WorkshopRoom.removeParticipant")(
    function*(participantId: ParticipantId) {
      yield* Effect.annotateCurrentSpan(
        Telemetry.Attr.participantId,
        participantId
      )

      const changed = yield* transaction(Effect.gen(function*() {
        yield* participants.markRemoved(
          participantId,
          yield* Clock.currentTimeMillis
        )
        const pollIds = yield* responses.removeForParticipant(participantId)
        const changed = yield* Effect.forEach(
          pollIds,
          (pollId) => Effect.orDie(loadPoll(pollId))
        )
        yield* Effect.forEach(changed, pollChanged, { discard: true })

        return changed
      }))

      yield* Effect.annotateCurrentSpan(
        "workshop.participant.removed_responses",
        changed.length
      )
    }
  )

  // Presenter View

  const getPresenterSnapshot = Effect.fn("WorkshopRoom.getPresenterSnapshot")(
    function*(presentationId: PresentationId) {
      yield* ensurePresentation(presentationId)

      const { revision, joinCode, maybeActive } = yield* Effect.all({
        revision: changes.currentRevision,
        joinCode: joinCodes.current,
        maybeActive: polls.findActive
      })
      const activePoll = Option.isSome(maybeActive) &&
          maybeActive.value.presentationId === presentationId
        ? yield* getResults(maybeActive.value.id).pipe(Effect.orDie)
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
    startTimer,
    closePoll,
    closeTimedPoll,
    clearResponses,
    hideEntry,
    setHiddenResults,
    revealResults,
    getResults,
    respond,
    listParticipants: participants.list.pipe(
      Effect.withSpan("WorkshopRoom.listParticipants")
    ),
    removeParticipant,
    getParticipantSnapshot,
    getParticipantSnapshots,
    getJoinCode: Effect.map(joinCodes.current, ({ code }) => code),
    verifyJoinCode,
    changeJoinCode,
    getPresenterSnapshot,
    onChange: changes.onChange
  })
})

export const WorkshopRoomLayer = Layer.effect(WorkshopRoom, make).pipe(
  Layer.provide([RoomChangesLayer, RepositoriesLayer, Digest.layerWebCrypto])
)

const pollRef = (poll: Poll): PollRef => ({
  pollId: poll.id,
  presentationId: poll.presentationId
})

const toParticipantSnapshot = (
  maybePoll: Option.Option<Poll>,
  revision: number,
  maybeResponse: Option.Option<ParticipantResponse>
): ParticipantSnapshot =>
  Option.match(maybePoll, {
    onNone: () =>
      ParticipantSnapshot.make({ activePoll: null, response: null, revision }),
    onSome: (poll) =>
      ParticipantSnapshot.make({
        activePoll: ParticipantPoll.make({
          id: poll.id,
          kind: poll.kind,
          question: poll.question,
          options: poll.options,
          timer: poll.timer
        }),
        response: Option.getOrNull(maybeResponse),
        revision
      })
  })

const encoder = new TextEncoder()
