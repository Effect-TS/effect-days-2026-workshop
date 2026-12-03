import {
  ActionFailure,
  Confirmation,
  currentPresentation,
  PollFilter,
  selectedPoll
} from "#domain"
import { GetPresentations, LivePresenter, LiveResults } from "#queries"
import { AppRoute } from "#routes"
import {
  PollId,
  PollKind,
  type Presentation,
  PresentationId,
  type PresenterSnapshot,
  type ResultsSnapshot
} from "@workshop/domain"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { type Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

const DashboardRoute = AppRoute.subset(["Dashboard"])
type DashboardRoute = typeof DashboardRoute.Type

export const DashboardPageProps = Schema.Struct({ route: DashboardRoute })
export type DashboardPageProps = typeof DashboardPageProps.Type

/** The one dialog that can be open. */
export const DashboardDialog = UiSchema.TaggedEnum({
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
  Confirm: { confirmation: Confirmation },
  /** A new Join Code being typed. Saving it signs every Participant out. */
  JoinCode: { joinCode: Schema.String }
})
export type DashboardDialog = typeof DashboardDialog.Type

export type PollForm = typeof DashboardDialog.cases.PollForm.Type

export const DashboardPageModel = Schema.Struct({
  /** The Poll the inspector shows; none picks the Active Poll, else the first. */
  maybeSelectedPollId: Schema.Option(PollId),
  filter: PollFilter,
  /** The title being typed while renaming the Presentation. */
  maybeRenaming: Schema.Option(
    Schema.Struct({ presentationId: PresentationId, title: Schema.String })
  ),
  maybeDialog: Schema.Option(DashboardDialog),
  /** Why the last action failed, shown until it's dismissed or the next one starts. */
  maybeFailure: Schema.Option(ActionFailure)
})
export type DashboardPageModel = typeof DashboardPageModel.Type

export const DashboardPageMessage = UiSchema.TaggedEnum({
  ClickedPoll: { pollId: PollId },
  PickedPollFilter: { filter: PollFilter },
  ClickedToggleTheme: {},
  ClickedNewPresentation: {},
  UpdatedNewTitle: { title: Schema.String },
  ClickedRename: { presentationId: PresentationId, title: Schema.String },
  UpdatedRenameTitle: { title: Schema.String },
  SubmittedRenameForm: {},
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
  PickedPollKind: { kind: PollKind },
  UpdatedPollQuestion: { question: Schema.String },
  UpdatedPollOptions: { options: Schema.String },
  SubmittedDialogForm: {},
  ClickedActivatePoll: { pollId: PollId },
  ClickedClosePoll: { pollId: PollId },
  ToggledHiddenResultsSwitch: { pollId: PollId, hiddenResults: Schema.Boolean },
  ClickedRevealResults: { pollId: PollId },
  ClickedMovePoll: {
    presentationId: PresentationId,
    pollIds: Schema.Array(PollId)
  },
  ClickedDestructive: { confirmation: Confirmation },
  ClickedChangeJoinCode: { joinCode: Schema.String },
  UpdatedJoinCode: { joinCode: Schema.String },
  RequestedCloseDialog: {},
  RequestedCloseRename: {},
  ClickedDismissError: {},
  SucceededCreatePresentation: {},
  FailedCreatePresentation: { failure: ActionFailure },
  SucceededRenamePresentation: {},
  FailedRenamePresentation: { failure: ActionFailure },
  SucceededDeletePresentation: {},
  FailedDeletePresentation: { failure: ActionFailure },
  SucceededAddMultipleChoicePoll: {},
  FailedAddMultipleChoicePoll: { failure: ActionFailure },
  SucceededAddWordCloudPoll: {},
  FailedAddWordCloudPoll: { failure: ActionFailure },
  SucceededEditPoll: {},
  FailedEditPoll: { failure: ActionFailure },
  SucceededDeletePoll: {},
  FailedDeletePoll: { failure: ActionFailure },
  SucceededClearResponses: {},
  FailedClearResponses: { failure: ActionFailure },
  SucceededChangeJoinCode: {},
  FailedChangeJoinCode: { failure: ActionFailure },
  FailedPollAction: { failure: ActionFailure }
})
export type DashboardPageMessage = typeof DashboardPageMessage.Type

/** The Presentation showing, once the list has loaded. A failed refetch keeps the last list. */
export const showing = (
  presentations: AsyncResult.AsyncResult<ReadonlyArray<Presentation>, unknown>,
  route: DashboardRoute
): Option.Option<Presentation> =>
  Option.flatMap(
    AsyncResult.value(presentations),
    (loaded) =>
      currentPresentation(
        loaded,
        Option.fromUndefinedOr(route.search.presentation)
      )
  )

/** The latest snapshot a stream query holds: none before it loads, or when its subject doesn't exist. */
export const latestSnapshot = <A extends PresenterSnapshot | ResultsSnapshot>(
  result: AsyncResult.AsyncResult<Option.Option<A>, unknown>
): Option.Option<A> => Option.flatten(AsyncResult.value(result))

export const DashboardPageDef = Html.component({
  name: "DashboardPage",
  props: DashboardPageProps,
  model: DashboardPageModel,
  message: DashboardPageMessage,
  queries: {
    presentations: { query: GetPresentations, args: () => ({}) },
    presenter: {
      query: LivePresenter,
      args: ({ props, queries }) =>
        showing(queries.presentations, props.route).pipe(
          Option.map((presentation) => ({ presentationId: presentation.id })),
          Option.getOrUndefined
        )
    },
    inspected: {
      query: LiveResults,
      args: ({ model, props, queries }) =>
        showing(queries.presentations, props.route).pipe(
          Option.flatMap((presentation) =>
            selectedPoll(presentation, {
              maybeSelectedPollId: model.maybeSelectedPollId,
              maybePresenter: latestSnapshot(queries.presenter)
            })
          ),
          Option.map((poll) => ({ pollId: poll.id })),
          Option.getOrUndefined
        )
    }
  }
})

/** `$` in the Dashboard's update handlers, for the update helpers they compose. */
export type DashboardPageUpdate = Component.Update<
  DashboardPageModel,
  DashboardPageMessage,
  never,
  DashboardPageProps,
  {
    readonly presentations: Component.QueryOne<typeof GetPresentations>
    readonly presenter: Component.QueryOne<typeof LivePresenter>
    readonly inspected: Component.QueryOne<typeof LiveResults>
  }
>
