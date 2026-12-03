import {
  ActionButton,
  AppShell,
  button,
  ConfirmDialog,
  failureMessage,
  Icon,
  JoinCodeDialog,
  matchLoadable,
  NewPresentationDialog,
  Overview,
  PollFormDialog,
  PollInspector,
  PollTable,
  refreshFailure,
  StaleBanner
} from "#components"
import {
  ActionFailure,
  Confirmation,
  currentPresentation,
  type LiveSnapshots,
  parseOptions,
  PollFilter,
  selectedPoll
} from "#domain"
import { GetPresentations, LivePresenter, LiveResults } from "#queries"
import {
  ActivatePoll,
  annotated,
  ApiClient,
  Attr,
  ClosePoll,
  failingWithActionFailure,
  LiveStream,
  RevealResults,
  ToggleTheme
} from "#services"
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
import { Command, Component, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { evolve } from "effect/ui/UiStruct"
import { AppRoute } from "../../routes.ts"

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
    error: ActionFailure,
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
    error: ActionFailure,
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

/** A Poll action reports nothing when it succeeds, and why it failed when it doesn't. */
const reportingFailure = Command.match({
  onSuccess: () => Component.noop,
  onFailure: (failure: ActionFailure) =>
    DashboardPageMessage.FailedPollAction({ failure })
})

/** The Commands that disable the Dashboard's controls while they run. */
const actions: ReadonlyArray<
  Command.Definition<never, unknown, false, unknown>
> = [
  CreatePresentation,
  RenamePresentation,
  DeletePresentation,
  AddMultipleChoicePoll,
  AddWordCloudPoll,
  EditPoll,
  DeletePoll,
  ReorderPolls,
  ClearResponses,
  SetHiddenResults,
  ChangeJoinCode,
  ActivatePoll,
  ClosePoll,
  RevealResults
]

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
  const busy = Array.some(actions, (action) => h.isRunning(action))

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
              maybeFailure: model.maybeFailure,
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
      maybeFailure: Option.none()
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

    ClickedToggleTheme: ($) => $.run(ToggleTheme.make({}).pipe(Command.asNoop)),

    ClickedNewPresentation: ($) =>
      $.evolve({
        maybeFailure: Option.none(),
        maybeRenaming: Option.none(),
        maybeDialog: Option.some(DashboardDialog.NewPresentation({ title: "" }))
      }),

    UpdatedNewTitle: ($, { title }) =>
      $.evolve({
        maybeDialog: Option.map((dialog) =>
          DashboardDialog.is("NewPresentation")(dialog)
            ? evolve(dialog, { title })
            : dialog
        )
      }),

    ClickedRename: ($, { presentationId, title }) =>
      $.evolve({
        maybeFailure: Option.none(),
        maybeDialog: Option.none(),
        maybeRenaming: Option.some({ presentationId, title })
      }),

    UpdatedRenameTitle: ($, { title }) =>
      $.evolve({ maybeRenaming: Option.map(evolve({ title })) }),

    SubmittedRenameForm: ($) =>
      Option.match($.model.maybeRenaming, {
        onNone: () => $.model,
        onSome: (renaming) =>
          $.evolve({ maybeFailure: Option.none() }).run(
            RenamePresentation.make(renaming)
          )
      }),

    ClickedAddPoll: ($, { kind, presentationId }) =>
      $.evolve({
        maybeFailure: Option.none(),
        maybeRenaming: Option.none(),
        maybeDialog: Option.some(DashboardDialog.PollForm({
          presentationId,
          maybePollId: Option.none(),
          kind,
          question: "",
          options: "",
          optionsLocked: false
        }))
      }),

    ClickedEditPoll: ($, { poll }) =>
      $.evolve({
        maybeFailure: Option.none(),
        maybeRenaming: Option.none(),
        maybeDialog: Option.some(DashboardDialog.PollForm({
          presentationId: poll.presentationId,
          maybePollId: Option.some(poll.id),
          kind: poll.kind,
          question: poll.question,
          options: poll.options,
          optionsLocked: poll.kind === "multipleChoice" &&
            poll.responseCount > 0
        }))
      }),

    PickedPollKind: ($, { kind }) =>
      $.evolve({
        maybeDialog: Option.map((dialog) =>
          DashboardDialog.is("PollForm")(dialog)
            ? evolve(dialog, { kind })
            : dialog
        )
      }),

    UpdatedPollQuestion: ($, { question }) =>
      $.evolve({
        maybeDialog: Option.map((dialog) =>
          DashboardDialog.is("PollForm")(dialog)
            ? evolve(dialog, { question })
            : dialog
        )
      }),

    UpdatedPollOptions: ($, { options }) =>
      $.evolve({
        maybeDialog: Option.map((dialog) =>
          DashboardDialog.is("PollForm")(dialog)
            ? evolve(dialog, { options })
            : dialog
        )
      }),

    SubmittedDialogForm: ($) =>
      Option.match($.model.maybeDialog, {
        onNone: () => $.model,
        onSome: DashboardDialog.match({
          NewPresentation: ({ title }) =>
            $.evolve({ maybeFailure: Option.none() }).run(
              CreatePresentation.make({ title })
            ),

          PollForm: (form) =>
            $.evolve({ maybeFailure: Option.none() }).run(
              pollFormCommand(form)
            ),

          Confirm: ({ confirmation }) =>
            $.evolve({ maybeFailure: Option.none() }).run(
              confirmationCommand(confirmation)
            ),

          JoinCode: ({ joinCode }) =>
            $.evolve({ maybeFailure: Option.none() }).run(
              ChangeJoinCode.make({ joinCode })
            )
        })
      }),

    ClickedActivatePoll: ($, { pollId }) =>
      $.evolve({ maybeFailure: Option.none() }).run(
        ActivatePoll.make({ pollId }).pipe(reportingFailure)
      ),

    ClickedClosePoll: ($, { pollId }) =>
      $.evolve({ maybeFailure: Option.none() }).run(
        ClosePoll.make({ pollId }).pipe(reportingFailure)
      ),

    ToggledHiddenResultsSwitch: ($, { hiddenResults, pollId }) =>
      $.evolve({ maybeFailure: Option.none() }).run(
        SetHiddenResults.make({ pollId, hiddenResults }).pipe(reportingFailure)
      ),

    ClickedRevealResults: ($, { pollId }) =>
      $.evolve({ maybeFailure: Option.none() }).run(
        RevealResults.make({ pollId }).pipe(reportingFailure)
      ),

    ClickedMovePoll: ($, { pollIds, presentationId }) =>
      $.evolve({ maybeFailure: Option.none() }).run(
        ReorderPolls.make({ presentationId, pollIds }).pipe(reportingFailure)
      ),

    ClickedDestructive: ($, { confirmation }) =>
      $.evolve({
        maybeFailure: Option.none(),
        maybeRenaming: Option.none(),
        maybeDialog: Option.some(DashboardDialog.Confirm({ confirmation }))
      }),

    ClickedChangeJoinCode: ($, { joinCode }) =>
      $.evolve({
        maybeFailure: Option.none(),
        maybeRenaming: Option.none(),
        maybeDialog: Option.some(DashboardDialog.JoinCode({ joinCode }))
      }),

    UpdatedJoinCode: ($, { joinCode }) =>
      $.evolve({
        maybeDialog: Option.map((dialog) =>
          DashboardDialog.is("JoinCode")(dialog)
            ? evolve(dialog, { joinCode })
            : dialog
        )
      }),

    RequestedCloseDialog: ($) =>
      $.evolve({ maybeFailure: Option.none(), maybeDialog: Option.none() }),

    RequestedCloseRename: ($) =>
      $.evolve({ maybeFailure: Option.none(), maybeRenaming: Option.none() }),

    ClickedDismissError: ($) => $.evolve({ maybeFailure: Option.none() }),

    SucceededCreatePresentation: ($) =>
      $.evolve({ maybeDialog: Option.none() }),

    FailedCreatePresentation: ($, { failure }) =>
      $.evolve({ maybeFailure: Option.some(failure) }),

    SucceededRenamePresentation: ($) =>
      $.evolve({ maybeRenaming: Option.none() }),

    FailedRenamePresentation: ($, { failure }) =>
      $.evolve({ maybeFailure: Option.some(failure) }),

    SucceededDeletePresentation: ($) =>
      $.evolve({ maybeDialog: Option.none() }),

    FailedDeletePresentation: ($, { failure }) =>
      $.evolve({ maybeFailure: Option.some(failure) }),

    SucceededAddMultipleChoicePoll: ($) =>
      $.evolve({ maybeDialog: Option.none() }),

    FailedAddMultipleChoicePoll: ($, { failure }) =>
      $.evolve({ maybeFailure: Option.some(failure) }),

    SucceededAddWordCloudPoll: ($) => $.evolve({ maybeDialog: Option.none() }),

    FailedAddWordCloudPoll: ($, { failure }) =>
      $.evolve({ maybeFailure: Option.some(failure) }),

    SucceededEditPoll: ($) => $.evolve({ maybeDialog: Option.none() }),

    FailedEditPoll: ($, { failure }) =>
      $.evolve({ maybeFailure: Option.some(failure) }),

    SucceededDeletePoll: ($) => $.evolve({ maybeDialog: Option.none() }),

    FailedDeletePoll: ($, { failure }) =>
      $.evolve({ maybeFailure: Option.some(failure) }),

    SucceededClearResponses: ($) => $.evolve({ maybeDialog: Option.none() }),

    FailedClearResponses: ($, { failure }) =>
      $.evolve({ maybeFailure: Option.some(failure) }),

    SucceededChangeJoinCode: ($) => $.evolve({ maybeDialog: Option.none() }),

    FailedChangeJoinCode: ($, { failure }) =>
      $.evolve({ maybeFailure: Option.some(failure) }),

    FailedPollAction: ($, { failure }) =>
      $.evolve({ maybeFailure: Option.some(failure) })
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
      ActivatePoll.layer,
      ClosePoll.layer,
      RevealResults.layer,
      ToggleTheme.layer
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
