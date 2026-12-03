/**
 * The Dashboard's state and messages, and what it derives from them: which
 * Presentation and Poll are showing, and each Poll's live status and count.
 */
import { UiSchema } from "effect/ui"
import {
  PollId,
  PollKind,
  type PollStatus,
  PresentationId,
  PresenterSnapshot,
  ResultsSnapshot,
  type Poll,
  type Presentation
} from "@workshop/domain"
import { Schema } from "effect"
import { ActionResult } from "../Commands.ts"
import { Theme } from "../Theme.ts"

/** A destructive action waiting for the Facilitator to confirm it. */
export const PendingConfirmation = Schema.Union([
  Schema.Struct({ action: Schema.Literal("deletePresentation"), presentationId: PresentationId, title: Schema.String }),
  Schema.Struct({
    action: Schema.Literals(["deletePoll", "clearResponses"]),
    pollId: PollId,
    question: Schema.String,
    responseCount: Schema.Int
  })
])
export type PendingConfirmation = typeof PendingConfirmation.Type

/** The one dialog that can be open. */
export const Dialog = Schema.Union([
  Schema.TaggedStruct("NewPresentation", { title: Schema.String }),
  Schema.TaggedStruct("PollForm", {
    presentationId: PresentationId,
    /** `null` when adding a Poll. */
    pollId: Schema.NullOr(PollId),
    kind: PollKind,
    question: Schema.String,
    /** One option label per line. */
    options: Schema.String,
    /** A Multiple Choice Poll with Responses keeps its options until they're cleared. */
    optionsLocked: Schema.Boolean
  }),
  Schema.TaggedStruct("Confirm", { pending: PendingConfirmation }),
  /** A new Join Code being typed. Saving it signs every Participant out. */
  Schema.TaggedStruct("JoinCode", { joinCode: Schema.String })
])
export type Dialog = typeof Dialog.Type

export const PollFilter = Schema.Literals(["all", "draft", "active", "closed"])
export type PollFilter = typeof PollFilter.Type

export const Props = Schema.Struct({
  /** The Presentation the URL asks for, if any. */
  presentationId: Schema.NullOr(PresentationId),
  /** Whether the URL asks for the New Presentation dialog, as the sidebar's button does from other pages. */
  newPresentation: Schema.Boolean
})

export const Model = Schema.Struct({
  /** The Poll the inspector shows; `null` picks the Active Poll, else the first. */
  selectedPollId: Schema.NullOr(PollId),
  filter: PollFilter,
  /** The title being typed while renaming the Presentation. */
  renaming: Schema.NullOr(Schema.Struct({ presentationId: PresentationId, title: Schema.String })),
  dialog: Schema.NullOr(Dialog),
  /** The Poll whose Slidev snippet was just copied, if any. */
  copiedSnippet: Schema.NullOr(PollId),
  busy: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  /** The newest Presenter snapshot of the showing Presentation: its Active Poll, live. */
  presenter: Schema.NullOr(PresenterSnapshot),
  /** The newest results of the inspected Poll, live. */
  inspected: Schema.NullOr(ResultsSnapshot)
})
export type Model = typeof Model.Type

export const Message = UiSchema.TaggedEnum({
  ClickedSelectPoll: { pollId: PollId },
  ClickedFilter: { filter: PollFilter },
  ClickedToggleTheme: {},
  CompletedToggleTheme: { theme: Theme },
  ClickedNewPresentation: {},
  ChangedNewTitle: { value: Schema.String },
  ClickedRename: { presentationId: PresentationId, title: Schema.String },
  ChangedRenameTitle: { value: Schema.String },
  SubmittedRename: {},
  ClickedAddPoll: { presentationId: PresentationId, kind: PollKind },
  ClickedEditPoll: {
    poll: Schema.Struct({
      id: PollId,
      presentationId: PresentationId,
      kind: PollKind,
      question: Schema.String,
      options: Schema.String,
      responseCount: Schema.Int
    })
  },
  ChangedPollKind: { kind: PollKind },
  ChangedPollQuestion: { value: Schema.String },
  ChangedPollOptions: { value: Schema.String },
  SubmittedDialog: {},
  ClickedActivatePoll: { pollId: PollId },
  ClickedClosePoll: { pollId: PollId },
  ClickedHiddenResults: { pollId: PollId, hiddenResults: Schema.Boolean },
  ClickedRevealResults: { pollId: PollId },
  ClickedMovePoll: { presentationId: PresentationId, pollIds: Schema.Array(PollId) },
  ClickedDestructive: { pending: PendingConfirmation },
  ClickedChangeJoinCode: { joinCode: Schema.String },
  ChangedJoinCode: { value: Schema.String },
  ClickedCancel: {},
  ClickedCopySnippet: { pollId: PollId, text: Schema.String },
  CompletedCopySnippet: { pollId: PollId, copied: Schema.Boolean },
  ClickedDismissError: {},
  CompletedPollAction: { result: ActionResult },
  CompletedDialog: { result: ActionResult },
  CompletedRename: { result: ActionResult },
  ReceivedPresenter: { snapshot: PresenterSnapshot },
  ReceivedPollResults: { snapshot: ResultsSnapshot }
})
export type Message = typeof Message.Type

// -----------------------------------------------------------------------------
// Derived state
// -----------------------------------------------------------------------------

/** The Presentation to show: the one asked for, else one with an Active Poll, else the first. */
export function currentPresentation(
  presentations: ReadonlyArray<Presentation>,
  requested: PresentationId | null
): Presentation | null {
  return (
    presentations.find((presentation) => presentation.id === requested) ??
    presentations.find((presentation) => presentation.polls.some((poll) => poll.status === "active")) ??
    presentations[0] ??
    null
  )
}

/** The Poll the inspector shows: the one picked, else the Active Poll, else the first. */
export function selectedPoll(presentation: Presentation, model: Model): Poll | null {
  const polls = presentation.polls
  return (
    polls.find((poll) => poll.id === model.selectedPollId) ??
    polls.find((poll) => liveStatus(poll, model) === "active") ??
    polls[0] ??
    null
  )
}

/**
 * A Poll's status with the live Presenter snapshot applied: the Poll it
 * names is the Active one, and any other Poll the list still calls active
 * has since been closed (by an Embed, or another tab).
 */
export function liveStatus(poll: Poll, model: Model): PollStatus {
  const presenter = model.presenter
  if (presenter === null || presenter.presentationId !== poll.presentationId) return poll.status
  if (presenter.activePoll !== null && presenter.activePoll.pollId === poll.id) return presenter.activePoll.status
  return poll.status === "active" ? "closed" : poll.status
}

/** How many Responses a Poll has, from the newest live snapshot that covers it. */
export function liveCount(poll: Poll, model: Model): number {
  if (model.inspected !== null && model.inspected.pollId === poll.id) return model.inspected.total
  const active = model.presenter?.activePoll
  if (active !== undefined && active !== null && active.pollId === poll.id) return active.total
  return poll.responseCount
}

export function statusLabel(status: PollStatus): string {
  switch (status) {
    case "draft":
      return "Draft"
    case "active":
      return "Active"
    case "closed":
      return "Closed"
  }
}

export function kindLabel(kind: PollKind): string {
  return kind === "wordCloud" ? "Word Cloud" : "Multiple Choice"
}

export function responseCountLabel(count: number): string {
  return count === 1 ? "1 Response" : `${count} Responses`
}

/** One label per non-blank line. The server trims and validates them. */
export function parseOptions(text: string): ReadonlyArray<string> {
  return text.split("\n").filter((line) => line.trim().length > 0)
}

export function swap<A>(items: ReadonlyArray<A>, i: number, j: number): ReadonlyArray<A> {
  const copy = [...items]
  ;[copy[i], copy[j]] = [copy[j]!, copy[i]!]
  return copy
}

export function percent(count: number, total: number): number {
  return total === 0 ? 0 : Math.round((count / total) * 100)
}
