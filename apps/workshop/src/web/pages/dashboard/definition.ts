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
  type ResultsSnapshot,
  TimedPollSeconds
} from "@workshop/domain"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { type Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

const DashboardRoute = AppRoute.subset(["Dashboard"])
type DashboardRoute = typeof DashboardRoute.Type

export const DashboardPageProps = Schema.Struct({ route: DashboardRoute })
export type DashboardPageProps = typeof DashboardPageProps.Type

export const DashboardDialog = UiSchema.TaggedEnum({
  NewPresentation: { title: Schema.String },
  PollForm: {
    presentationId: PresentationId,
    maybePollId: Schema.Option(PollId),
    kind: PollKind,
    question: Schema.String,
    options: Schema.String,
    optionsLocked: Schema.Boolean
  },
  Confirm: { confirmation: Confirmation },
  JoinCode: { joinCode: Schema.String }
})
export type DashboardDialog = typeof DashboardDialog.Type

export type PollForm = typeof DashboardDialog.cases.PollForm.Type

export const DashboardPageModel = Schema.Struct({
  maybeSelectedPollId: Schema.Option(PollId),
  filter: PollFilter,
  maybeRenaming: Schema.Option(
    Schema.Struct({ presentationId: PresentationId, title: Schema.String })
  ),
  maybeDialog: Schema.Option(DashboardDialog),
  maybeFailure: Schema.Option(ActionFailure),
  /** The time limit picked for the next Timed Poll. */
  timerSeconds: TimedPollSeconds,
  /** Ticks only while a Timed Poll is running. */
  maybeNow: Schema.Option(Schema.Int)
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
  PickedTimerPreset: { seconds: TimedPollSeconds },
  ClickedStartTimer: { pollId: PollId, seconds: TimedPollSeconds },
  TickedClock: { now: Schema.Int },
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
