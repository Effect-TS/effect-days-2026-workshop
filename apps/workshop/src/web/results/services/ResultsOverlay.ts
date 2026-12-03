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
import type { ParticipantResponse, PollId, ResponseInput, ResultsSnapshot } from "@workshop/domain"

/** The Response the server will store for `response`: a Word Cloud entry normalised as the server does. */
export const expectedResponse = (pollId: PollId, response: ResponseInput): ParticipantResponse =>
  "text" in response
    ? { pollId, optionId: null, text: response.text.trim().replace(/\s+/g, " ").toLowerCase() }
    : { pollId, optionId: response.optionId, text: null }

/** A write this overlay tracks, from `issue` until it's confirmed or dropped. */
export interface WriteId {
  readonly pollId: PollId
  readonly id: number
}

interface Write {
  readonly id: number
  readonly to: ParticipantResponse
  /** The Workshop revision the write took, or null while it's in flight. */
  revision: number | null
}

interface PollState {
  /** The answer the server held before the first write here, which older snapshots count. */
  base: ParticipantResponse | null
  /** Writes in the order they reached the server, failed ones removed. */
  writes: Array<Write>
  /** The newest snapshot from the server. */
  server: ResultsSnapshot | null
  /** The newest snapshot that arrived before the oldest write in flight was sent. */
  trusted: ResultsSnapshot | null
}

export class ResultsOverlay {
  private readonly polls = new Map<PollId, PollState>()
  private nextId = 0

  /** Records a snapshot from the server. Older ones than the newest seen are ignored. */
  received(snapshot: ResultsSnapshot): void {
    const state = this.state(snapshot.pollId)
    if (state.server !== null && snapshot.revision <= state.server.revision) return
    state.server = snapshot
    if (!inFlight(state)) state.trusted = snapshot
    this.prune(state)
  }

  /**
   * Starts tracking a write of `to`, sent now. `from` is the answer the
   * server holds for this Participant, used when no earlier write is tracked.
   */
  issue(pollId: PollId, from: ParticipantResponse | null, to: ParticipantResponse): WriteId {
    const state = this.state(pollId)
    if (state.writes.length === 0) state.base = from?.pollId === pollId ? from : null
    if (!inFlight(state)) state.trusted = state.server
    const id = this.nextId++
    state.writes.push({ id, to, revision: null })
    return { pollId, id }
  }

  /** The server stored the write at `revision`. */
  confirm(write: WriteId, revision: number): void {
    const state = this.polls.get(write.pollId)
    const found = state?.writes.find((each) => each.id === write.id)
    if (state === undefined || found === undefined) return
    found.revision = revision
    this.settled(state)
  }

  /** The write failed or was cancelled: the server kept what it had. */
  drop(write: WriteId): void {
    const state = this.polls.get(write.pollId)
    if (state === undefined) return
    state.writes = state.writes.filter((each) => each.id !== write.id)
    this.settled(state)
  }

  /** The results to show for a Poll, or null before the server sent any. */
  view(pollId: PollId): ResultsSnapshot | null {
    const state = this.polls.get(pollId)
    const snapshot = state?.trusted ?? null
    if (state === undefined || snapshot === null) return null
    const latest = state.writes.at(-1)
    if (latest === undefined) return snapshot
    let counted = state.base
    for (const write of state.writes) {
      if (write.revision !== null && write.revision <= snapshot.revision) counted = write.to
    }
    return withResponseChanged(snapshot, counted, latest.to)
  }

  private state(pollId: PollId): PollState {
    let state = this.polls.get(pollId)
    if (state === undefined) {
      state = { base: null, writes: [], server: null, trusted: null }
      this.polls.set(pollId, state)
    }
    return state
  }

  private settled(state: PollState): void {
    if (!inFlight(state)) state.trusted = state.server
    this.prune(state)
  }

  /** Forgets the writes once the server's snapshot counts them all. */
  private prune(state: PollState): void {
    const server = state.server
    if (server === null || inFlight(state)) return
    if (state.writes.every((write) => write.revision! <= server.revision)) {
      state.writes = []
      state.base = null
    }
  }
}

const inFlight = (state: PollState) => state.writes.some((write) => write.revision === null)

const sameAnswer = (a: ParticipantResponse | null, b: ParticipantResponse) =>
  a !== null && a.optionId === b.optionId && a.text === b.text

/**
 * `results` with one Participant's answer moved from `from` (null: they
 * hadn't answered) to `to`. Counts the server hides stay hidden, and Word
 * Cloud entries keep the server's order: most given first, then by text.
 */
export function withResponseChanged(
  results: ResultsSnapshot,
  from: ParticipantResponse | null,
  to: ParticipantResponse
): ResultsSnapshot {
  if (sameAnswer(from, to)) return results
  const delta = (matches: (response: ParticipantResponse) => boolean) =>
    (from !== null && matches(from) ? -1 : 0) + (matches(to) ? 1 : 0)
  const options = results.options.map((option) => {
    const change = delta((response) => response.optionId === option.id)
    return option.count === undefined || change === 0
      ? option
      : { ...option, count: Math.max(0, option.count + change) }
  })
  let entries = results.entries
  if (!results.hidden && results.kind === "wordCloud") {
    const counts = new Map(entries.map((entry) => [entry.text, entry.count]))
    if (from?.text != null && counts.has(from.text)) counts.set(from.text, counts.get(from.text)! - 1)
    if (to.text !== null) counts.set(to.text, (counts.get(to.text) ?? 0) + 1)
    entries = [...counts]
      .filter(([, count]) => count > 0)
      .map(([text, count]) => ({ text, count }))
      .sort((a, b) => b.count - a.count || (a.text < b.text ? -1 : a.text > b.text ? 1 : 0))
  }
  return { ...results, options, entries, total: results.total + (from === null ? 1 : 0) }
}
