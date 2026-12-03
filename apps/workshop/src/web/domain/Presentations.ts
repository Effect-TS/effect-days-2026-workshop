/**
 * Which Presentation and Poll the Dashboard shows, and each Poll's status and
 * Response count with the live streams applied.
 */
import {
  type Poll,
  PollId,
  type PollKind,
  type PollStatus,
  type Presentation,
  PresentationId,
  type PresenterSnapshot,
  type ResultsSnapshot
} from "@workshop/domain"
import { Array, Option, Schema } from "effect"
import { UiSchema } from "effect/ui"

/** Which Polls the Dashboard's table lists, by status. */
export const PollFilter = Schema.Literals(["all", "draft", "active", "closed"])
export type PollFilter = typeof PollFilter.Type

/** A destructive action waiting for the Facilitator to confirm it. */
export const Confirmation = UiSchema.TaggedEnum({
  DeletePresentation: { presentationId: PresentationId, title: Schema.String },
  DeletePoll: {
    pollId: PollId,
    question: Schema.String,
    responseCount: Schema.Int
  },
  ClearResponses: {
    pollId: PollId,
    question: Schema.String,
    responseCount: Schema.Int
  }
})
export type Confirmation = typeof Confirmation.Type

/**
 * What the live streams add to the Presentations list: the showing
 * Presentation's Presenter snapshot and the inspected Poll's results.
 */
export interface LiveSnapshots {
  readonly maybePresenter: Option.Option<PresenterSnapshot>
  readonly maybeInspected: Option.Option<ResultsSnapshot>
}

/** The Presentation to show: the one asked for, else one with an Active Poll, else the first. */
export const currentPresentation = (
  presentations: ReadonlyArray<Presentation>,
  maybeRequested: Option.Option<PresentationId>
): Option.Option<Presentation> =>
  Array.findFirst(
    presentations,
    (presentation) => Option.contains(maybeRequested, presentation.id)
  ).pipe(
    Option.orElse(() =>
      Array.findFirst(
        presentations,
        (presentation) =>
          Array.some(presentation.polls, (poll) => poll.status === "active")
      )
    ),
    Option.orElse(() => Array.head(presentations))
  )

/** The Poll the inspector shows: the one picked, else the Active Poll, else the first. */
export const selectedPoll = (
  presentation: Presentation,
  { maybePresenter, maybeSelectedPollId }: {
    readonly maybeSelectedPollId: Option.Option<PollId>
    readonly maybePresenter: Option.Option<PresenterSnapshot>
  }
): Option.Option<Poll> =>
  Array.findFirst(
    presentation.polls,
    (poll) => Option.contains(maybeSelectedPollId, poll.id)
  ).pipe(
    Option.orElse(() =>
      Array.findFirst(
        presentation.polls,
        (poll) => liveStatus(poll, maybePresenter) === "active"
      )
    ),
    Option.orElse(() => Array.head(presentation.polls))
  )

/**
 * A Poll's status with the live Presenter snapshot applied: the Poll it
 * names is the Active one, and any other Poll the list still calls active
 * has since been closed (by an Embed, or another tab).
 */
export const liveStatus = (
  poll: Poll,
  maybePresenter: Option.Option<PresenterSnapshot>
): PollStatus =>
  Option.match(
    Option.filter(maybePresenter, (presenter) =>
      presenter.presentationId === poll.presentationId),
    {
      onNone: () =>
        poll.status,
      onSome: (presenter) =>
        Option.match(activeResults(presenter, poll.id), {
          onNone: () => (poll.status === "active" ? "closed" : poll.status),
          onSome: (active) => active.status
        })
    }
  )

/** How many Responses a Poll has, from the newest live snapshot that covers it. */
export const liveCount = (
  poll: Poll,
  { maybeInspected, maybePresenter }: LiveSnapshots
): number =>
  Option.filter(maybeInspected, (results) => results.pollId === poll.id).pipe(
    Option.orElse(() =>
      Option.flatMap(
        maybePresenter,
        (presenter) => activeResults(presenter, poll.id)
      )
    ),
    Option.match({
      onNone: () => poll.responseCount,
      onSome: (results) => results.total
    })
  )

const statusLabels: globalThis.Record<PollStatus, string> = {
  draft: "Draft",
  active: "Active",
  closed: "Closed"
}

export const statusLabel = (status: PollStatus): string => statusLabels[status]

const kindLabels: globalThis.Record<PollKind, string> = {
  multipleChoice: "Multiple Choice",
  wordCloud: "Word Cloud"
}

export const kindLabel = (kind: PollKind): string => kindLabels[kind]

export const responseCountLabel = (
  count: number
): string => (count === 1 ? "1 Response" : `${count} Responses`)

/** One label per non-blank line. The server trims and validates them. */
export const parseOptions = (text: string): ReadonlyArray<string> =>
  Array.filter(text.split("\n"), (line) => line.trim() !== "")

/** `items` with the item at `from` and the item at `to` swapped. */
export const swapped = <A>(
  items: ReadonlyArray<A>,
  { from, to }: { readonly from: number; readonly to: number }
) =>
  Array.map(items, (item, index) => {
    if (index === from) {
      return items[to]!
    } else if (index === to) {
      return items[from]!
    } else {
      return item
    }
  })

export const percent = (
  count: number,
  total: number
): number => (total === 0 ? 0 : Math.round((count / total) * 100))

/** The Active Poll's results in `presenter`, when the Active Poll is `pollId`. */
const activeResults = (
  presenter: PresenterSnapshot,
  pollId: PollId
): Option.Option<ResultsSnapshot> =>
  Option.fromNullishOr(presenter.activePoll).pipe(
    Option.filter((active) => active.pollId === pollId)
  )
