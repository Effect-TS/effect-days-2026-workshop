/**
 * This Participant's own answers, laid over a Poll's live results before the
 * server's results count them. Plain state with no Effect, so it can be
 * tested on its own; `ResultsWrites` (`ResultsWrites.ts`) wraps it for the page.
 *
 * Results snapshots carry the Workshop revision of the Poll's last change,
 * and a `Respond` returns the revision its write took. So a snapshot older
 * than a confirmed write still counts the answer before it, and the overlay
 * moves this Participant's count from that answer to the latest one.
 *
 * While a write is in flight its revision isn't known yet, and a snapshot
 * that arrives then may or may not count it. The overlay holds such snapshots
 * back and keeps showing the last one that arrived before the write was sent,
 * until every write in flight settles.
 */
import type {
  EntryResult,
  ParticipantResponse,
  PollId,
  ResponseInput,
  ResultsSnapshot
} from "@workshop/domain"
import { Array, Option, Order, pipe } from "effect"

/** The Response the server will store for `response`: a Word Cloud entry normalised as the server does. */
export const expectedResponse = (
  pollId: PollId,
  response: ResponseInput
): ParticipantResponse =>
  "text" in response
    ? {
      pollId,
      optionId: null,
      text: response.text.trim().replace(/\s+/g, " ").toLowerCase()
    }
    : { pollId, optionId: response.optionId, text: null }

/** A write this overlay tracks, from `issue` until it's confirmed or dropped. */
export interface WriteId {
  readonly pollId: PollId
  readonly id: number
}

/** One Participant's answer moving from `maybeFrom` (none: they hadn't answered) to `to`. */
export interface AnswerChange {
  readonly maybeFrom: Option.Option<ParticipantResponse>
  readonly to: ParticipantResponse
}

interface Write {
  readonly id: number
  readonly to: ParticipantResponse
  /** The Workshop revision the write took, or none while it's in flight. */
  maybeRevision: Option.Option<number>
}

interface PollState {
  /** The answer the server held before the first write here, which older snapshots count. */
  maybeBase: Option.Option<ParticipantResponse>
  /** Writes in the order they reached the server, failed ones removed. */
  writes: ReadonlyArray<Write>
  /** The newest snapshot from the server. */
  maybeServer: Option.Option<ResultsSnapshot>
  /** The newest snapshot that arrived before the oldest write in flight was sent. */
  maybeTrusted: Option.Option<ResultsSnapshot>
}

export class ResultsOverlay {
  private readonly polls = new Map<PollId, PollState>()
  private nextId = 0

  /** Records a snapshot from the server. Older ones than the newest seen are ignored. */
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

  /**
   * Starts tracking a write of `to`, sent now. `maybeFrom` is the answer the
   * server holds for this Participant, used when no earlier write is tracked.
   */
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

  /** The server stored the write at `revision`. */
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

  /** The write failed or was cancelled: the server kept what it had. */
  drop(write: WriteId): void {
    const state = this.polls.get(write.pollId)
    if (state === undefined) {
      return
    }

    state.writes = Array.filter(state.writes, (each) => each.id !== write.id)
    this.settled(state)
  }

  /** The results to show for a Poll, or none before the server sent any. */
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

  /** Forgets the writes once the server's snapshot counts them all. */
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

/** Whether `snapshot` already counts `write`: the server stored it at or before the snapshot's revision. */
const isCountedBy = (write: Write, snapshot: ResultsSnapshot) =>
  Option.exists(
    write.maybeRevision,
    (revision) => revision <= snapshot.revision
  )

/** `snapshot` with this Participant's answer moved from the one it counts to the latest write's. */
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

/** Word Cloud entries in the server's order: most given first, then by text. */
const entryOrder = Order.combine(
  Order.flip(Order.mapInput(Order.Number, (entry: EntryResult) => entry.count)),
  Order.mapInput(Order.String, (entry: EntryResult) => entry.text)
)

/**
 * `results` with one Participant's answer moved from `maybeFrom` (none: they
 * hadn't answered) to `to`. Counts the server hides stay hidden, and Word
 * Cloud entries keep the server's order: most given first, then by text.
 */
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

/** How `change` moves the count of the answers `matches` selects: -1, 0 or +1. */
const countChange = (
  { maybeFrom, to }: AnswerChange,
  matches: (response: ParticipantResponse) => boolean
) => (Option.exists(maybeFrom, matches) ? -1 : 0) + (matches(to) ? 1 : 0)

/** Word Cloud entries with `change` applied: emptied entries dropped, `to`'s entry added when it's new. */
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
