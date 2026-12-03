import type {
  EntryResult,
  ParticipantResponse,
  PollId,
  ResponseInput,
  ResultsSnapshot
} from "@workshop/domain"
import { Array, Option, Order, pipe } from "effect"

/** Normalises a Word Cloud entry exactly as the server does. */
export const expectedResponse = (
  pollId: PollId,
  response: ResponseInput
): ParticipantResponse =>
  "text" in response
    ? {
      pollId,
      optionId: null,
      text: response.text
        .trim()
        .replace(/\s+/g, " ")
        .toLowerCase()
    }
    : { pollId, optionId: response.optionId, text: null }

export interface WriteId {
  readonly pollId: PollId
  readonly id: number
}

export interface AnswerChange {
  readonly maybeFrom: Option.Option<ParticipantResponse>
  readonly to: ParticipantResponse
}

interface Write {
  readonly id: number
  readonly to: ParticipantResponse
  maybeRevision: Option.Option<number>
}

interface PollState {
  maybeBase: Option.Option<ParticipantResponse>
  writes: ReadonlyArray<Write>
  maybeServer: Option.Option<ResultsSnapshot>
  /**
   * A snapshot that arrives while a write is in flight may or may not count
   * it, so the view holds to the newest one from before that write was sent.
   */
  maybeTrusted: Option.Option<ResultsSnapshot>
}

export class ResultsOverlay {
  private readonly polls = new Map<PollId, PollState>()
  private nextId = 0

  received(snapshot: ResultsSnapshot): void {
    const state = this.state(snapshot.pollId)
    if (
      Option.exists(
        state.maybeServer,
        (server) => snapshot.revision <= server.revision
      )
    ) {
      return
    }

    state.maybeServer = Option.some(snapshot)
    if (!inFlight(state)) {
      state.maybeTrusted = Option.some(snapshot)
    }
    this.prune(state)
  }

  issue(pollId: PollId, { maybeFrom, to }: AnswerChange): WriteId {
    const state = this.state(pollId)
    if (Array.isReadonlyArrayEmpty(state.writes)) {
      state.maybeBase = Option.filter(
        maybeFrom,
        (from) => from.pollId === pollId
      )
    }
    if (!inFlight(state)) {
      state.maybeTrusted = state.maybeServer
    }

    const id = this.nextId++
    state.writes = Array.append(state.writes, {
      id,
      to,
      maybeRevision: Option.none()
    })

    return { pollId, id }
  }

  confirm(write: WriteId, revision: number): void {
    const state = this.polls.get(write.pollId)
    if (state === undefined) {
      return
    }

    const maybeFound = Array.findFirst(
      state.writes,
      (each) => each.id === write.id
    )
    if (Option.isNone(maybeFound)) {
      return
    }

    maybeFound.value.maybeRevision = Option.some(revision)
    this.settled(state)
  }

  drop(write: WriteId): void {
    const state = this.polls.get(write.pollId)
    if (state === undefined) {
      return
    }

    state.writes = Array.filter(state.writes, (each) => each.id !== write.id)
    this.settled(state)
  }

  view(pollId: PollId): Option.Option<ResultsSnapshot> {
    return Option.fromNullishOr(this.polls.get(pollId)).pipe(
      Option.flatMap((state) =>
        Option.map(
          state.maybeTrusted,
          (snapshot) => withWrites(snapshot, state)
        )
      )
    )
  }

  private state(pollId: PollId): PollState {
    const existing = this.polls.get(pollId)
    if (existing !== undefined) {
      return existing
    }

    const state: PollState = {
      maybeBase: Option.none(),
      writes: [],
      maybeServer: Option.none(),
      maybeTrusted: Option.none()
    }
    this.polls.set(pollId, state)

    return state
  }

  private settled(state: PollState): void {
    if (!inFlight(state)) {
      state.maybeTrusted = state.maybeServer
    }
    this.prune(state)
  }

  private prune(state: PollState): void {
    const maybeServer = state.maybeServer
    if (Option.isNone(maybeServer) || inFlight(state)) {
      return
    }

    if (
      Array.every(
        state.writes,
        (write) => isCountedBy(write, maybeServer.value)
      )
    ) {
      state.writes = []
      state.maybeBase = Option.none()
    }
  }
}

const inFlight = (state: PollState) =>
  Array.some(state.writes, (write) => Option.isNone(write.maybeRevision))

const isCountedBy = (write: Write, snapshot: ResultsSnapshot) =>
  Option.exists(
    write.maybeRevision,
    (revision) => revision <= snapshot.revision
  )

const withWrites = (
  snapshot: ResultsSnapshot,
  state: PollState
): ResultsSnapshot =>
  Array.match(state.writes, {
    onEmpty: () => snapshot,
    onNonEmpty: (writes) =>
      withResponseChanged(snapshot, {
        maybeFrom: Array.findLast(
          writes,
          (write) => isCountedBy(write, snapshot)
        ).pipe(
          Option.map((write) => write.to),
          Option.orElse(() => state.maybeBase)
        ),
        to: Array.lastNonEmpty(writes).to
      })
  })

const sameAnswer = (a: ParticipantResponse, b: ParticipantResponse) =>
  a.optionId === b.optionId && a.text === b.text

/** Must match the server's order: most given first, then by text. */
const entryOrder = Order.combine(
  Order.flip(Order.mapInput(Order.Number, (entry: EntryResult) => entry.count)),
  Order.mapInput(Order.String, (entry: EntryResult) => entry.text)
)

export function withResponseChanged(
  results: ResultsSnapshot,
  change: AnswerChange
): ResultsSnapshot {
  const { maybeFrom, to } = change
  if (Option.exists(maybeFrom, (from) => sameAnswer(from, to))) {
    return results
  }

  const options = Array.map(results.options, (option) => {
    const delta = countChange(
      change,
      (response) => response.optionId === option.id
    )
    return option.count === undefined || delta === 0
      ? option
      : { ...option, count: Math.max(0, option.count + delta) }
  })
  const entries = !results.hidden && results.kind === "wordCloud"
    ? withEntryMoved(results.entries, change)
    : results.entries

  return {
    ...results,
    options,
    entries,
    total: results.total + (Option.isNone(maybeFrom) ? 1 : 0)
  }
}

const countChange = (
  { maybeFrom, to }: AnswerChange,
  matches: (response: ParticipantResponse) => boolean
) => (Option.exists(maybeFrom, matches) ? -1 : 0) + (matches(to) ? 1 : 0)

function withEntryMoved(
  entries: ReadonlyArray<EntryResult>,
  change: AnswerChange
): ReadonlyArray<EntryResult> {
  const moved = Array.map(entries, (entry) => ({
    text: entry.text,
    count: entry.count +
      countChange(change, (response) => response.text === entry.text)
  }))
  const maybeAdded = Option.fromNullishOr(change.to.text).pipe(
    Option.filter((text) =>
      !Array.some(entries, (entry) => entry.text === text)
    ),
    Option.map((text) => ({ text, count: 1 }))
  )

  return pipe(
    Array.appendAll(moved, Option.toArray(maybeAdded)),
    Array.filter((entry) => entry.count > 0),
    Array.sort(entryOrder)
  )
}
