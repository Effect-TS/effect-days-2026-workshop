import { PollId, PollKind, PresentationId, PresenterSnapshot, ResultsSnapshot } from "@workshop/domain"
import { Option, Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ActionResult } from "../Commands.ts"
import { GetPresentations, GetPresenter } from "../Queries.ts"
import { Theme } from "../Theme.ts"
import { showing } from "./derived.ts"

/** A destructive action waiting for the Facilitator to confirm it. */
export const PendingConfirmation = UiSchema.TaggedEnum({
  DeletePresentation: { presentationId: PresentationId, title: Schema.String },
  DeletePoll: { pollId: PollId, question: Schema.String, responseCount: Schema.Int },
  ClearResponses: { pollId: PollId, question: Schema.String, responseCount: Schema.Int }
})
export type PendingConfirmation = typeof PendingConfirmation.Type

/** The one dialog that can be open. */
export const Dialog = UiSchema.TaggedEnum({
  NewPresentation: { title: Schema.String },
  PollForm: {
    presentationId: PresentationId,
    /** None when adding a Poll. */
    maybePollId: Schema.Option(PollId),
    kind: PollKind,
    question: Schema.String,
    /** One option label per line. */
    options: Schema.String,
    /** A Multiple Choice Poll with Responses keeps its options until they're cleared. */
    optionsLocked: Schema.Boolean
  },
  Confirm: { pending: PendingConfirmation },
  /** A new Join Code being typed. Saving it signs every Participant out. */
  JoinCode: { joinCode: Schema.String }
})
export type Dialog = typeof Dialog.Type

/** The dialog that adds a Poll or edits one. */
export type PollForm = typeof Dialog.cases.PollForm.Type

/** The title being typed while renaming a Presentation. */
export const Renaming = Schema.Struct({ presentationId: PresentationId, title: Schema.String })
export type Renaming = typeof Renaming.Type

export const PollFilter = Schema.Literals(["all", "draft", "active", "closed"])
export type PollFilter = typeof PollFilter.Type

export const Props = Schema.Struct({
  /** The Presentation the URL asks for, if any. */
  maybePresentationId: Schema.Option(PresentationId),
  /** Whether the URL asks for the New Presentation dialog, as the sidebar's button does from other pages. */
  newPresentation: Schema.Boolean
})
export type Props = typeof Props.Type

export const Model = Schema.Struct({
  /** The Poll the inspector shows; none picks the Active Poll, else the first. */
  maybeSelectedPollId: Schema.Option(PollId),
  filter: PollFilter,
  maybeRenaming: Schema.Option(Renaming),
  maybeDialog: Schema.Option(Dialog),
  busy: Schema.Boolean,
  maybeError: Schema.Option(Schema.String),
  /** The newest Presenter snapshot of the showing Presentation: its Active Poll, live. */
  maybePresenter: Schema.Option(PresenterSnapshot),
  /** The newest results of the inspected Poll, live. */
  maybeInspected: Schema.Option(ResultsSnapshot)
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
  ClickedDismissError: {},
  CompletedPollAction: { result: ActionResult },
  CompletedDialog: { result: ActionResult },
  CompletedRename: { result: ActionResult },
  ReceivedPresenter: { snapshot: PresenterSnapshot },
  ReceivedPollResults: { snapshot: ResultsSnapshot }
})
export type Message = typeof Message.Type

/**
 * The Facilitators' Dashboard: every Presentation in the sidebar, the
 * showing one's numbers and Polls in the middle, and the selected Poll's
 * live results and controls on the right.
 */
export const DashboardPageDef = Html.component({
  name: "DashboardPage",
  props: Props,
  model: Model,
  message: Message,
  queries: {
    presentations: { query: GetPresentations, args: () => ({}) },
    presenter: {
      query: GetPresenter,
      args: ({ props, queries }) =>
        showing(queries.presentations, props.maybePresentationId).pipe(
          Option.map((presentation) => ({ presentationId: presentation.id })),
          Option.getOrUndefined
        )
    }
  }
})
