/**
 * What the Dashboard derives from its Model and queries: which Presentation
 * and Poll are showing, each Poll's live status and count, and the labels
 * its views show.
 */
import type {
  Poll,
  PollKind,
  PollStatus,
  Presentation,
  PresentationId,
  PresenterSnapshot,
  ResultsSnapshot
} from "@workshop/domain"
import { Array, Option, pipe } from "effect"
import type { AsyncResult } from "effect/reactivity"
import { evolve } from "effect/ui/UiStruct"
import * as LiveStream from "../LiveStream.ts"
import { latestValue } from "../ui/Loadable.ts"
import type { Model } from "./definition.ts"

// -----------------------------------------------------------------------------
// Showing
// -----------------------------------------------------------------------------

/** The Presentation to show: the one asked for, else one with an Active Poll, else the first. */
export function currentPresentation(
  presentations: ReadonlyArray<Presentation>,
  maybeRequested: Option.Option<PresentationId>
): Option.Option<Presentation> {
  return maybeRequested.pipe(
    Option.flatMap((requested) => Array.findFirst(presentations, (presentation) => presentation.id === requested)),
    Option.orElse(() =>
      Array.findFirst(presentations, (presentation) =>
        Array.some(presentation.polls, (poll) => poll.status === "active")
      )
    ),
    Option.orElse(() => Array.head(presentations))
  )
}

/** The Presentation showing, once the list has loaded. A failed refetch keeps the last list. */
export function showing(
  presentations: AsyncResult.AsyncResult<ReadonlyArray<Presentation>, unknown>,
  maybeRequested: Option.Option<PresentationId>
): Option.Option<Presentation> {
  return Option.flatMap(latestValue(presentations), (loaded) => currentPresentation(loaded, maybeRequested))
}

/** The Poll the inspector shows: the one picked, else the Active Poll, else the first. */
export function selectedPoll(presentation: Presentation, model: Model): Option.Option<Poll> {
  const polls = presentation.polls

  return model.maybeSelectedPollId.pipe(
    Option.flatMap((selectedPollId) => Array.findFirst(polls, (poll) => poll.id === selectedPollId)),
    Option.orElse(() => Array.findFirst(polls, (poll) => liveStatus(poll, model) === "active")),
    Option.orElse(() => Array.head(polls))
  )
}

/**
 * The model with its Presenter snapshot replaced by the newest of the live
 * stream's and the `presenter` query's for `presentation`. A command refetches
 * the query, so a missed or late live snapshot can't leave a Poll's status stale.
 */
export function withPresenter(
  model: Model,
  {
    presentation,
    queries
  }: {
    readonly presentation: Presentation
    readonly queries: { readonly presenter: AsyncResult.AsyncResult<Option.Option<PresenterSnapshot>, unknown> }
  }
): Model {
  return evolve(model, {
    maybePresenter: (maybePresenter) =>
      LiveStream.newest(Option.flatten(latestValue(queries.presenter)), ofPresentation(maybePresenter, presentation.id))
  })
}

/** The snapshot when it belongs to `presentationId`, so another Presentation's revision doesn't win. */
export function ofPresentation<A extends { readonly presentationId: PresentationId }>(
  maybeSnapshot: Option.Option<A>,
  presentationId: PresentationId
): Option.Option<A> {
  return Option.filter(maybeSnapshot, (snapshot) => snapshot.presentationId === presentationId)
}

// -----------------------------------------------------------------------------
// Live status
// -----------------------------------------------------------------------------

/**
 * A Poll's status with the live Presenter snapshot applied: the Poll it
 * names is the Active one, and any other Poll the list still calls active
 * has since been closed (by an Embed, or another tab).
 */
export function liveStatus(poll: Poll, model: Model): PollStatus {
  return Option.match(ofPresentation(model.maybePresenter, poll.presentationId), {
    onNone: () => poll.status,
    onSome: (presenter) =>
      Option.match(activeSnapshot(presenter, poll), {
        onNone: () => (poll.status === "active" ? "closed" : poll.status),
        onSome: (active) => active.status
      })
  })
}

/** How many Responses a Poll has, from the newest live snapshot that covers it. */
export function liveCount(poll: Poll, model: Model): number {
  return model.maybeInspected.pipe(
    Option.filter((inspected) => inspected.pollId === poll.id),
    Option.orElse(() => Option.flatMap(model.maybePresenter, (presenter) => activeSnapshot(presenter, poll))),
    Option.match({
      onNone: () => poll.responseCount,
      onSome: (snapshot) => snapshot.total
    })
  )
}

/** The Presenter snapshot's Active Poll results, when `poll` is the Active Poll. */
function activeSnapshot(presenter: PresenterSnapshot, poll: Poll): Option.Option<ResultsSnapshot> {
  return Option.filter(Option.fromNullOr(presenter.activePoll), (active) => active.pollId === poll.id)
}

// -----------------------------------------------------------------------------
// Labels
// -----------------------------------------------------------------------------

const statusLabels: { readonly [Status in PollStatus]: string } = {
  draft: "Draft",
  active: "Active",
  closed: "Closed"
}

export function statusLabel(status: PollStatus): string {
  return statusLabels[status]
}

export function kindLabel(kind: PollKind): string {
  return kind === "wordCloud" ? "Word Cloud" : "Multiple Choice"
}

export function responseCountLabel(count: number): string {
  return count === 1 ? "1 Response" : `${count} Responses`
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** One label per non-blank line. The server trims and validates them. */
export function parseOptions(text: string): ReadonlyArray<string> {
  return Array.filter(text.split("\n"), (line) => line.trim() !== "")
}

/** `items` with the items at `from` and `to` swapped, or none when either is out of range. */
export function swap<A>(
  items: ReadonlyArray<A>,
  { from, to }: { readonly from: number; readonly to: number }
): Option.Option<ReadonlyArray<A>> {
  return Option.flatMap(Option.all([Array.get(items, from), Array.get(items, to)]), ([moving, displaced]) =>
    pipe(items, Array.replace(from, displaced), Option.flatMap(Array.replace(to, moving)))
  )
}

export function percent(count: number, total: number): number {
  return total === 0 ? 0 : Math.round((count / total) * 100)
}
