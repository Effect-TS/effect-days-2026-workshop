import {
  type Poll,
  PollId,
  type PollKind,
  type PollStatus,
  type Presentation,
  PresentationId,
  type PresenterSnapshot,
  type ResultsSnapshot,
  type RunningTimer
} from "@workshop/domain"
import { Array, Option, Schema } from "effect"
import { UiSchema } from "effect/ui"

export const PollFilter = Schema.Literals(["all", "draft", "active", "closed"])
export type PollFilter = typeof PollFilter.Type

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

export interface LiveSnapshots {
  readonly maybePresenter: Option.Option<PresenterSnapshot>
  readonly maybeInspected: Option.Option<ResultsSnapshot>
}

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
 * Only one Poll is Active at a time, so any other Poll the list still calls
 * active has since been closed (by a deck, or another tab).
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

/**
 * The Poll's running timer, from the freshest snapshot that shows it. A Poll
 * that's no longer active has none.
 */
export const liveTimer = (
  poll: Poll,
  { maybeInspected, maybePresenter }: LiveSnapshots
): RunningTimer | null => {
  if (liveStatus(poll, maybePresenter) !== "active") {
    return null
  }

  return Option.filter(maybeInspected, (results) => results.pollId === poll.id)
    .pipe(
      Option.orElse(() =>
        Option.flatMap(
          maybePresenter,
          (presenter) => activeResults(presenter, poll.id)
        )
      ),
      Option.match({
        onNone: () => poll.timer,
        onSome: (results) => results.timer
      })
    )
}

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

export const parseOptions = (text: string): ReadonlyArray<string> =>
  Array.filter(text.split("\n"), (line) => line.trim() !== "")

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

const activeResults = (
  presenter: PresenterSnapshot,
  pollId: PollId
): Option.Option<ResultsSnapshot> =>
  Option.fromNullishOr(presenter.activePoll).pipe(
    Option.filter((active) => active.pollId === pollId)
  )
