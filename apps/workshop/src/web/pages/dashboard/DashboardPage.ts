import { ActionButton } from "#components/ActionButton"
import { AppShell } from "#components/AppShell"
import { Icon } from "#components/Icon"
import {
  failureMessage,
  matchLoadable,
  refreshFailure,
  StaleBanner
} from "#components/Loadable"
import { button } from "#components/Styles"
import { Action, ActionFailure, isRunning } from "#domain/Action"
import {
  Confirmation,
  currentPresentation,
  type LiveSnapshots,
  parseOptions,
  PollFilter,
  selectedPoll
} from "#domain/Presentations"
import { GetPresentations } from "#queries/GetPresentations"
import { LivePresenter } from "#queries/LivePresenter"
import { LiveResults } from "#queries/LiveResults"
import {
  PollId,
  PollKind,
  type Presentation,
  PresentationId,
  type PresenterSnapshot,
  type ResultsSnapshot
} from "@workshop/domain"
import { Array, Effect, Layer, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Router, UiSchema, UiStruct } from "effect/ui"
import { Html } from "effect/ui/html"
import {
  ApiClient,
  failingWithActionFailure
} from "../../api/services/ApiClient.ts"
import { LiveStream } from "../../live/services/LiveStream.ts"
import {
  ConfirmDialog,
  JoinCodeDialog,
  NewPresentationDialog,
  PollFormDialog
} from "../../presentations/components/Dialogs.ts"
import { Overview } from "../../presentations/components/Overview.ts"
import { PollInspector } from "../../presentations/components/PollInspector.ts"
import { PollTable } from "../../presentations/components/PollTable.ts"
import { PollControls } from "../../presentations/services/PollControls.ts"
import { AppRoute } from "../../routes.ts"
import { annotated, Attr } from "../../telemetry/Spans.ts"
import { ThemeStorage } from "../../theme/services/ThemeStorage.ts"

const DashboardRoute = AppRoute.subset(["Dashboard"])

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
type PollForm = typeof DashboardDialog.cases.PollForm.Type

export const DashboardPageModel = Schema.Struct({
  /** The Poll the inspector shows; none picks the Active Poll, else the first. */
  maybeSelectedPollId: Schema.Option(PollId),
  filter: PollFilter,
  /** The title being typed while renaming the Presentation. */
  maybeRenaming: Schema.Option(
    Schema.Struct({ presentationId: PresentationId, title: Schema.String })
  ),
  maybeDialog: Schema.Option(DashboardDialog),
  action: Action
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
  SucceededReorderPolls: {},
  FailedReorderPolls: { failure: ActionFailure },
  SucceededClearResponses: {},
  FailedClearResponses: { failure: ActionFailure },
  SucceededSetHiddenResults: {},
  FailedSetHiddenResults: { failure: ActionFailure },
  SucceededChangeJoinCode: {},
  FailedChangeJoinCode: { failure: ActionFailure },
  SucceededActivatePoll: {},
  FailedActivatePoll: { failure: ActionFailure },
  SucceededClosePoll: {},
  FailedClosePoll: { failure: ActionFailure },
  SucceededRevealResults: {},
  FailedRevealResults: { failure: ActionFailure }
})
export type DashboardPageMessage = typeof DashboardPageMessage.Type

export class CreatePresentation extends Command.Service<CreatePresentation>()(
  "dashboard/CreatePresentation",
  {
    args: { title: Schema.String },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ title }) =>
        client.facilitator.createPresentation({ payload: { title } }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededCreatePresentation(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedCreatePresentation({ failure })
          })
        )
    })
  )
}

export class RenamePresentation extends Command.Service<RenamePresentation>()(
  "dashboard/RenamePresentation",
  {
    args: { presentationId: PresentationId, title: Schema.String },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ presentationId, title }) =>
        client.facilitator.renamePresentation({
          params: { presentationId },
          payload: { title }
        }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededRenamePresentation(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedRenamePresentation({ failure })
          }),
          annotated({ [Attr.presentationId]: presentationId })
        )
    })
  )
}

export class DeletePresentation extends Command.Service<DeletePresentation>()(
  "dashboard/DeletePresentation",
  {
    args: { presentationId: PresentationId },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ presentationId }) =>
        client.facilitator.deletePresentation({ params: { presentationId } })
          .pipe(
            failingWithActionFailure,
            Effect.match({
              onSuccess: () =>
                DashboardPageMessage.SucceededDeletePresentation(),
              onFailure: (failure) =>
                DashboardPageMessage.FailedDeletePresentation({ failure })
            }),
            annotated({ [Attr.presentationId]: presentationId })
          )
    })
  )
}

export class AddMultipleChoicePoll
  extends Command.Service<AddMultipleChoicePoll>()(
    "dashboard/AddMultipleChoicePoll",
    {
      args: {
        presentationId: PresentationId,
        question: Schema.String,
        options: Schema.Array(Schema.String)
      },
      success: DashboardPageMessage,
      invalidates: () => [GetPresentations]
    }
  )
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ options, presentationId, question }) =>
        client.facilitator.addMultipleChoicePoll({
          params: { presentationId },
          payload: { question, options }
        }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () =>
              DashboardPageMessage.SucceededAddMultipleChoicePoll(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedAddMultipleChoicePoll({ failure })
          }),
          annotated({
            [Attr.presentationId]: presentationId,
            [Attr.pollKind]: "multipleChoice"
          })
        )
    })
  )
}

export class AddWordCloudPoll
  extends Command.Service<AddWordCloudPoll>()("dashboard/AddWordCloudPoll", {
    args: { presentationId: PresentationId, question: Schema.String },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ presentationId, question }) =>
        client.facilitator.addWordCloudPoll({
          params: { presentationId },
          payload: { question }
        }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededAddWordCloudPoll(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedAddWordCloudPoll({ failure })
          }),
          annotated({
            [Attr.presentationId]: presentationId,
            [Attr.pollKind]: "wordCloud"
          })
        )
    })
  )
}

export class EditPoll
  extends Command.Service<EditPoll>()("dashboard/EditPoll", {
    args: {
      pollId: PollId,
      question: Schema.String,
      options: Schema.Array(Schema.String)
    },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ options, pollId, question }) =>
        client.facilitator.editPoll({
          params: { pollId },
          payload: { question, options }
        }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededEditPoll(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedEditPoll({ failure })
          }),
          annotated({ [Attr.pollId]: pollId })
        )
    })
  )
}

export class DeletePoll
  extends Command.Service<DeletePoll>()("dashboard/DeletePoll", {
    args: { pollId: PollId },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ pollId }) =>
        client.facilitator.deletePoll({ params: { pollId } }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededDeletePoll(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedDeletePoll({ failure })
          }),
          annotated({ [Attr.pollId]: pollId })
        )
    })
  )
}

export class ReorderPolls
  extends Command.Service<ReorderPolls>()("dashboard/ReorderPolls", {
    args: { presentationId: PresentationId, pollIds: Schema.Array(PollId) },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ pollIds, presentationId }) =>
        client.facilitator.reorderPolls({
          params: { presentationId },
          payload: { pollIds }
        }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededReorderPolls(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedReorderPolls({ failure })
          }),
          annotated({ [Attr.presentationId]: presentationId })
        )
    })
  )
}

export class ClearResponses
  extends Command.Service<ClearResponses>()("dashboard/ClearResponses", {
    args: { pollId: PollId },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ pollId }) =>
        client.facilitator.clearResponses({ params: { pollId } }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededClearResponses(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedClearResponses({ failure })
          }),
          annotated({ [Attr.pollId]: pollId })
        )
    })
  )
}

export class SetHiddenResults
  extends Command.Service<SetHiddenResults>()("dashboard/SetHiddenResults", {
    args: { pollId: PollId, hiddenResults: Schema.Boolean },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ hiddenResults, pollId }) =>
        client.facilitator.setHiddenResults({
          params: { pollId },
          payload: { hiddenResults }
        }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededSetHiddenResults(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedSetHiddenResults({ failure })
          }),
          annotated({ [Attr.pollId]: pollId })
        )
    })
  )
}

/**
 * Replaces the Join Code, which signs every Participant out until they join
 * again with the new one. Presenter Views get the new code over their live
 * streams.
 */
export class ChangeJoinCode
  extends Command.Service<ChangeJoinCode>()("dashboard/ChangeJoinCode", {
    args: { joinCode: Schema.String },
    success: DashboardPageMessage
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      // Never record the Join Code itself.
      return ({ joinCode }) =>
        client.facilitator.changeJoinCode({ payload: { joinCode } }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededChangeJoinCode(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedChangeJoinCode({ failure })
          })
        )
    })
  )
}

export class ActivatePoll
  extends Command.Service<ActivatePoll>()("dashboard/ActivatePoll", {
    args: { pollId: PollId },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return ({ pollId }) =>
        polls.activate(pollId).pipe(
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededActivatePoll(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedActivatePoll({ failure })
          })
        )
    })
  )
}

export class ClosePoll
  extends Command.Service<ClosePoll>()("dashboard/ClosePoll", {
    args: { pollId: PollId },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return ({ pollId }) =>
        polls.close(pollId).pipe(
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededClosePoll(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedClosePoll({ failure })
          })
        )
    })
  )
}

export class RevealResults
  extends Command.Service<RevealResults>()("dashboard/RevealResults", {
    args: { pollId: PollId },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return ({ pollId }) =>
        polls.revealResults(pollId).pipe(
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededRevealResults(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedRevealResults({ failure })
          })
        )
    })
  )
}

/** Switches between light and dark. Nothing on the page depends on which is showing. */
export class ToggleTheme
  extends Command.Service<ToggleTheme>()("dashboard/ToggleTheme", { args: {} })
{
  static readonly layer = this.toLayer(
    ThemeStorage.useSync((storage) => () => storage.toggle)
  )
}

const DashboardPageDef = Html.component({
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

/** The action is done: the controls come back. */
const settled = { action: Action.Idle() } satisfies UiStruct.EvolveFields<
  DashboardPageModel
>

/** A dialog's action is done: the dialog closes. */
const closedDialog = {
  action: Action.Idle(),
  maybeDialog: Option.none()
} satisfies UiStruct.EvolveFields<DashboardPageModel>

/** An action starts: the controls are disabled until it settles, and the last failure goes. */
const running = { action: Action.Running() } satisfies UiStruct.EvolveFields<
  DashboardPageModel
>

const failed = (failure: ActionFailure) =>
  ({ action: Action.Failed({ failure }) }) satisfies UiStruct.EvolveFields<
    DashboardPageModel
  >

/** The last failure, dismissed. An action that's running keeps running. */
const dismissedFailure = (
  action: Action
): Action => (Action.is("Failed")(action) ? Action.Idle() : action)

const openedDialog = (dialog: DashboardDialog) =>
  ({
    action: dismissedFailure,
    maybeRenaming: Option.none(),
    maybeDialog: Option.some(dialog)
  }) satisfies UiStruct.EvolveFields<DashboardPageModel>

/** The Poll form's fields changed, while it's the open dialog. */
const evolvedPollForm = (fields: UiStruct.EvolveFields<PollForm>) =>
  ({
    maybeDialog: Option.map((dialog) =>
      DashboardDialog.is("PollForm")(dialog)
        ? UiStruct.evolve(dialog, fields)
        : dialog
    )
  }) satisfies UiStruct.EvolveFields<DashboardPageModel>

const emptyState = DashboardPageDef.fragment((h) =>
  h.main.class("hero-glow flex flex-1 items-center justify-center p-7")
    .children(
      h.div.class("flex max-w-sm flex-col items-center gap-3 text-center")
        .children(
          h.p.class("eyebrow").children("getting started"),
          h.h1.class("text-xl font-semibold tracking-tight").children(
            "No Presentations yet"
          ),
          h.p
            .class("text-muted-foreground")
            .children(
              "A Presentation holds the Polls you run during one talk or workshop."
            ),
          ActionButton(h, {
            variant: "primary",
            onPress: DashboardPageMessage.ClickedNewPresentation()
          })
            .class("mt-2")
            .children(Icon(h, "plus").class("size-3.5"), "New Presentation")
        )
    )
)

const dialogView = DashboardPageDef.fragment((h, { busy, dialog }: {
  readonly dialog: DashboardDialog
  readonly busy: boolean
}) => {
  const frame = {
    busy,
    onSubmit: DashboardPageMessage.SubmittedDialogForm(),
    onClose: DashboardPageMessage.RequestedCloseDialog()
  }

  return DashboardDialog.match(dialog, {
    NewPresentation: ({ title }) =>
      NewPresentationDialog(h, {
        ...frame,
        title,
        onTitle: (title) => DashboardPageMessage.UpdatedNewTitle({ title })
      }),
    PollForm: (form) =>
      PollFormDialog(h, {
        ...frame,
        adding: Option.isNone(form.maybePollId),
        kind: form.kind,
        question: form.question,
        options: form.options,
        optionsLocked: form.optionsLocked,
        onKind: (kind) => DashboardPageMessage.PickedPollKind({ kind }),
        onQuestion: (question) =>
          DashboardPageMessage.UpdatedPollQuestion({ question }),
        onOptions: (options) =>
          DashboardPageMessage.UpdatedPollOptions({ options })
      }),
    Confirm: ({ confirmation }) => ConfirmDialog(h, { ...frame, confirmation }),
    JoinCode: ({ joinCode }) =>
      JoinCodeDialog(h, {
        ...frame,
        joinCode,
        onJoinCode: (joinCode) =>
          DashboardPageMessage.UpdatedJoinCode({ joinCode })
      })
  })
})

const dashboardView = DashboardPageDef.view((h, model) => {
  const maybePresentations = AsyncResult.value(h.queries.presentations)
  const maybePresentation = showing(h.queries.presentations, h.props.route)
  const live: LiveSnapshots = {
    maybePresenter: latestSnapshot(h.queries.presenter),
    maybeInspected: latestSnapshot(h.queries.inspected)
  }
  const busy = isRunning(model.action)
  const maybeFailure = Action.is("Failed")(model.action)
    ? Option.some(model.action.failure)
    : Option.none()

  // A failed refetch of the Presenter snapshot shows too: the Join Code may be out of date.
  const maybeRefreshFailure = Option.orElse(
    refreshFailure(h.queries.presentations),
    () =>
      Option.flatMap(
        maybePresentation,
        () => failureMessage(h.queries.presenter)
      )
  )

  const presentationView = (presentation: Presentation) => {
    const maybePoll = selectedPoll(presentation, {
      maybeSelectedPollId: model.maybeSelectedPollId,
      maybePresenter: live.maybePresenter
    })

    return h.div
      .class(
        "min-h-0 flex-1 overflow-auto xl:grid xl:grid-cols-[minmax(0,1fr)_380px] xl:overflow-hidden"
      )
      .children(
        h.main
          .class("hero-glow min-w-0 px-7 pt-6 pb-10 xl:overflow-auto")
          .children(
            Overview(h, {
              presentation,
              live,
              maybeRenameTitle: model.maybeRenaming.pipe(
                Option.filter((renaming) =>
                  renaming.presentationId === presentation.id
                ),
                Option.map((renaming) => renaming.title)
              ),
              busy,
              maybeFailure,
              onRename: DashboardPageMessage.ClickedRename({
                presentationId: presentation.id,
                title: presentation.title
              }),
              onRenameTitle: (title) =>
                DashboardPageMessage.UpdatedRenameTitle({ title }),
              onSubmitRename: DashboardPageMessage.SubmittedRenameForm(),
              onCancelRename: DashboardPageMessage.RequestedCloseRename(),
              onDismissFailure: DashboardPageMessage.ClickedDismissError(),
              onConfirm: (confirmation) =>
                DashboardPageMessage.ClickedDestructive({ confirmation }),
              onChangeJoinCode: (joinCode) =>
                DashboardPageMessage.ClickedChangeJoinCode({ joinCode })
            }),
            PollTable(h, {
              presentation,
              live,
              filter: model.filter,
              maybeSelectedPollId: Option.map(maybePoll, (poll) => poll.id),
              busy,
              onSelectPoll: (pollId) =>
                DashboardPageMessage.ClickedPoll({ pollId }),
              onFilter: (filter) =>
                DashboardPageMessage.PickedPollFilter({ filter }),
              onActivatePoll: (pollId) =>
                DashboardPageMessage.ClickedActivatePoll({ pollId }),
              onClosePoll: (pollId) =>
                DashboardPageMessage.ClickedClosePoll({ pollId }),
              onAddPoll: (kind) =>
                DashboardPageMessage.ClickedAddPoll({
                  presentationId: presentation.id,
                  kind
                })
            })
          ),
        Option.match(maybePoll, {
          onNone: () => null,
          onSome: (poll) =>
            PollInspector(h, {
              presentation,
              poll,
              live,
              busy,
              onMovePolls: (pollIds) =>
                DashboardPageMessage.ClickedMovePoll({
                  presentationId: presentation.id,
                  pollIds
                }),
              onEditPoll: (responseCount) =>
                DashboardPageMessage.ClickedEditPoll({
                  poll: {
                    id: poll.id,
                    presentationId: poll.presentationId,
                    kind: poll.kind,
                    question: poll.question,
                    options: Array.map(poll.options, (option) => option.label)
                      .join("\n"),
                    responseCount
                  }
                }),
              onActivatePoll: DashboardPageMessage.ClickedActivatePoll({
                pollId: poll.id
              }),
              onClosePoll: DashboardPageMessage.ClickedClosePoll({
                pollId: poll.id
              }),
              onHiddenResults: (hiddenResults) =>
                DashboardPageMessage.ToggledHiddenResultsSwitch({
                  pollId: poll.id,
                  hiddenResults
                }),
              onRevealResults: DashboardPageMessage.ClickedRevealResults({
                pollId: poll.id
              }),
              onConfirm: (confirmation) =>
                DashboardPageMessage.ClickedDestructive({ confirmation })
            })
        })
      )
  }

  const main = matchLoadable(h.queries.presentations, {
    onLoading: () =>
      h.p.class("p-7 text-subtle-foreground").children("Loading…"),
    onFailure: (message) =>
      h.p.class("p-7 text-destructive").attr("role", "alert").children(message),
    onValue: () =>
      Option.match(maybePresentation, {
        onNone: () => emptyState(h),
        onSome: presentationView
      })
  })

  return h.div.children(
    AppShell(h, {
      section: "presentations",
      maybePresentations,
      maybeCurrentPresentationId: Option.map(
        maybePresentation,
        (presentation) => presentation.id
      ),
      crumbs: Option.match(maybePresentation, {
        onNone: () => ["Presentations"],
        onSome: (presentation) => ["Presentations", presentation.title]
      }),
      onToggleTheme: DashboardPageMessage.ClickedToggleTheme(),
      onNewPresentation: DashboardPageMessage.ClickedNewPresentation(),
      actions: Option.match(maybePresentation, {
        onNone: () => [],
        onSome: (presentation) => [
          h.a
            .class(button("primary"))
            .attr(
              "href",
              AppRoute.Present.href({
                params: { presentationId: presentation.id }
              })
            )
            .children(
              Icon(h, "play").class("size-3.5 fill-current stroke-0"),
              "Present"
            )
        ]
      }),
      children: [StaleBanner(h, maybeRefreshFailure), main]
    }),
    Option.match(model.maybeDialog, {
      onNone: () => null,
      onSome: (dialog) => dialogView(h, { dialog, busy })
    })
  )
})

/**
 * The Facilitators' Dashboard: every Presentation in the sidebar, the
 * showing one's numbers and Polls in the middle, and the selected Poll's
 * live results and controls on the right.
 */
export const DashboardPageNoDeps = DashboardPageDef.make({
  init: ($) => {
    const model = (
      maybeDialog: Option.Option<DashboardDialog>
    ): DashboardPageModel => ({
      maybeSelectedPollId: Option.none(),
      filter: "all",
      maybeRenaming: Option.none(),
      maybeDialog,
      action: Action.Idle()
    })

    // `?new` opens the New Presentation dialog once: dropped from the URL, a reload doesn't reopen it.
    return $.props.route.search.new === true
      ? $.set(
        model(Option.some(DashboardDialog.NewPresentation({ title: "" })))
      ).run(
        Router.patchSearch(AppRoute, $.props.route, { new: undefined }).pipe(
          Command.asNoop
        )
      )
      : model(Option.none())
  },
  update: {
    ClickedPoll: ($, { pollId }) =>
      $.evolve({ maybeSelectedPollId: Option.some(pollId) }),

    PickedPollFilter: ($, { filter }) => $.evolve({ filter }),

    ClickedToggleTheme: ($) => $.run(ToggleTheme.make({})),

    ClickedNewPresentation: ($) =>
      $.evolve(openedDialog(DashboardDialog.NewPresentation({ title: "" }))),

    UpdatedNewTitle: ($, { title }) =>
      $.evolve({
        maybeDialog: Option.map((dialog) =>
          DashboardDialog.is("NewPresentation")(dialog)
            ? UiStruct.evolve(dialog, { title })
            : dialog
        )
      }),

    ClickedRename: ($, { presentationId, title }) =>
      $.evolve({
        action: dismissedFailure,
        maybeDialog: Option.none(),
        maybeRenaming: Option.some({ presentationId, title })
      }),

    UpdatedRenameTitle: ($, { title }) =>
      $.evolve({ maybeRenaming: Option.map(UiStruct.evolve({ title })) }),

    SubmittedRenameForm: ($) =>
      Option.match($.model.maybeRenaming, {
        onNone: () => $.model,
        onSome: (renaming) =>
          $.evolve(running).run(RenamePresentation.make(renaming))
      }),

    ClickedAddPoll: ($, { kind, presentationId }) =>
      $.evolve(openedDialog(DashboardDialog.PollForm({
        presentationId,
        maybePollId: Option.none(),
        kind,
        question: "",
        options: "",
        optionsLocked: false
      }))),

    ClickedEditPoll: ($, { poll }) =>
      $.evolve(openedDialog(DashboardDialog.PollForm({
        presentationId: poll.presentationId,
        maybePollId: Option.some(poll.id),
        kind: poll.kind,
        question: poll.question,
        options: poll.options,
        optionsLocked: poll.kind === "multipleChoice" && poll.responseCount > 0
      }))),

    PickedPollKind: ($, { kind }) => $.evolve(evolvedPollForm({ kind })),

    UpdatedPollQuestion: ($, { question }) =>
      $.evolve(evolvedPollForm({ question })),

    UpdatedPollOptions: ($, { options }) =>
      $.evolve(evolvedPollForm({ options })),

    SubmittedDialogForm: ($) =>
      Option.match($.model.maybeDialog, {
        onNone: () => $.model,
        onSome: DashboardDialog.match({
          NewPresentation: ({ title }) =>
            $.evolve(running).run(CreatePresentation.make({ title })),
          PollForm: (form) => $.evolve(running).run(pollFormCommand(form)),
          Confirm: ({ confirmation }) =>
            $.evolve(running).run(confirmationCommand(confirmation)),
          JoinCode: ({ joinCode }) =>
            $.evolve(running).run(ChangeJoinCode.make({ joinCode }))
        })
      }),

    ClickedActivatePoll: ($, { pollId }) =>
      $.evolve(running).run(ActivatePoll.make({ pollId })),

    ClickedClosePoll: ($, { pollId }) =>
      $.evolve(running).run(ClosePoll.make({ pollId })),

    ToggledHiddenResultsSwitch: ($, { hiddenResults, pollId }) =>
      $.evolve(running).run(SetHiddenResults.make({ pollId, hiddenResults })),

    ClickedRevealResults: ($, { pollId }) =>
      $.evolve(running).run(RevealResults.make({ pollId })),

    ClickedMovePoll: ($, { pollIds, presentationId }) =>
      $.evolve(running).run(ReorderPolls.make({ presentationId, pollIds })),

    ClickedDestructive: ($, { confirmation }) =>
      $.evolve(openedDialog(DashboardDialog.Confirm({ confirmation }))),

    ClickedChangeJoinCode: ($, { joinCode }) =>
      $.evolve(openedDialog(DashboardDialog.JoinCode({ joinCode }))),

    UpdatedJoinCode: ($, { joinCode }) =>
      $.evolve({
        maybeDialog: Option.map((dialog) =>
          DashboardDialog.is("JoinCode")(dialog)
            ? UiStruct.evolve(dialog, { joinCode })
            : dialog
        )
      }),

    RequestedCloseDialog: ($) =>
      $.evolve({ action: dismissedFailure, maybeDialog: Option.none() }),

    RequestedCloseRename: ($) =>
      $.evolve({ action: dismissedFailure, maybeRenaming: Option.none() }),

    ClickedDismissError: ($) => $.evolve({ action: dismissedFailure }),

    SucceededCreatePresentation: ($) => $.evolve(closedDialog),

    FailedCreatePresentation: ($, { failure }) => $.evolve(failed(failure)),

    SucceededRenamePresentation: ($) =>
      $.evolve({ action: Action.Idle(), maybeRenaming: Option.none() }),

    FailedRenamePresentation: ($, { failure }) => $.evolve(failed(failure)),

    SucceededDeletePresentation: ($) => $.evolve(closedDialog),

    FailedDeletePresentation: ($, { failure }) => $.evolve(failed(failure)),

    SucceededAddMultipleChoicePoll: ($) => $.evolve(closedDialog),

    FailedAddMultipleChoicePoll: ($, { failure }) => $.evolve(failed(failure)),

    SucceededAddWordCloudPoll: ($) => $.evolve(closedDialog),

    FailedAddWordCloudPoll: ($, { failure }) => $.evolve(failed(failure)),

    SucceededEditPoll: ($) => $.evolve(closedDialog),

    FailedEditPoll: ($, { failure }) => $.evolve(failed(failure)),

    SucceededDeletePoll: ($) => $.evolve(closedDialog),

    FailedDeletePoll: ($, { failure }) => $.evolve(failed(failure)),

    SucceededReorderPolls: ($) => $.evolve(settled),

    FailedReorderPolls: ($, { failure }) => $.evolve(failed(failure)),

    SucceededClearResponses: ($) => $.evolve(closedDialog),

    FailedClearResponses: ($, { failure }) => $.evolve(failed(failure)),

    SucceededSetHiddenResults: ($) => $.evolve(settled),

    FailedSetHiddenResults: ($, { failure }) => $.evolve(failed(failure)),

    SucceededChangeJoinCode: ($) => $.evolve(closedDialog),

    FailedChangeJoinCode: ($, { failure }) => $.evolve(failed(failure)),

    SucceededActivatePoll: ($) => $.evolve(settled),

    FailedActivatePoll: ($, { failure }) => $.evolve(failed(failure)),

    SucceededClosePoll: ($) => $.evolve(settled),

    FailedClosePoll: ($, { failure }) => $.evolve(failed(failure)),

    SucceededRevealResults: ($) => $.evolve(settled),

    FailedRevealResults: ($, { failure }) => $.evolve(failed(failure))
  },
  view: dashboardView
})

export const DashboardPage = DashboardPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      GetPresentations.layer,
      LivePresenter.layer,
      LiveResults.layer,
      CreatePresentation.layer,
      RenamePresentation.layer,
      DeletePresentation.layer,
      AddMultipleChoicePoll.layer,
      AddWordCloudPoll.layer,
      EditPoll.layer,
      DeletePoll.layer,
      ReorderPolls.layer,
      ClearResponses.layer,
      ChangeJoinCode.layer,
      SetHiddenResults.layer,
      Layer.mergeAll(ActivatePoll.layer, ClosePoll.layer, RevealResults.layer)
        .pipe(Layer.provide(PollControls.layer)),
      ToggleTheme.layer.pipe(Layer.provide(ThemeStorage.layer))
    ).pipe(Layer.provide(LiveStream.layer), Layer.provide(ApiClient.layer))
  )
)

/** The Presentation showing, once the list has loaded. A failed refetch keeps the last list. */
function showing(
  presentations: AsyncResult.AsyncResult<ReadonlyArray<Presentation>, unknown>,
  route: DashboardPageProps["route"]
): Option.Option<Presentation> {
  return Option.flatMap(
    AsyncResult.value(presentations),
    (loaded) =>
      currentPresentation(
        loaded,
        Option.fromUndefinedOr(route.search.presentation)
      )
  )
}

/** The latest snapshot a stream query holds: none before it loads, or when its subject doesn't exist. */
function latestSnapshot<A extends PresenterSnapshot | ResultsSnapshot>(
  result: AsyncResult.AsyncResult<Option.Option<A>, unknown>
): Option.Option<A> {
  return Option.flatten(AsyncResult.value(result))
}

function pollFormCommand(form: PollForm) {
  return Option.match(form.maybePollId, {
    onSome: (pollId) =>
      EditPoll.make({
        pollId,
        question: form.question,
        options: parseOptions(form.options)
      }),
    onNone: () =>
      form.kind === "wordCloud"
        ? AddWordCloudPoll.make({
          presentationId: form.presentationId,
          question: form.question
        })
        : AddMultipleChoicePoll.make({
          presentationId: form.presentationId,
          question: form.question,
          options: parseOptions(form.options)
        })
  })
}

const confirmationCommand = Confirmation.match({
  DeletePresentation: ({ presentationId }) =>
    DeletePresentation.make({ presentationId }),
  DeletePoll: ({ pollId }) => DeletePoll.make({ pollId }),
  ClearResponses: ({ pollId }) => ClearResponses.make({ pollId })
})
