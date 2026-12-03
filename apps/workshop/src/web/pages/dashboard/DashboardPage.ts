import { AppShell } from "#components/AppShell"
import { Icon } from "#components/Icon"
import { failureMessage, latestValue, matchLoadable, refreshFailure, StaleBanner } from "#components/Loadable"
import { button } from "#components/Styles"
import { ActionResult } from "#domain/ActionResult"
import {
  currentPresentation,
  DashboardMessage,
  DashboardModel,
  type Dialog,
  parseOptions,
  type PendingConfirmation,
  selectedPoll
} from "#domain/Dashboard"
import { Theme } from "#domain/Theme"
import { GetPresentations } from "#queries/GetPresentations"
import { GetPresenter } from "#queries/GetPresenter"
import { GetResults } from "#queries/GetResults"
import { PollId, type Presentation, PresentationId, type PresenterSnapshot } from "@workshop/domain"
import { Effect, Layer, Schema, Stream } from "effect"
import type { AsyncResult } from "effect/reactivity"
import { Command, Component, Router, Subscription } from "effect/ui"
import { Html } from "effect/ui/html"
import { makeApiClient, toActionResult } from "../../api/ApiClient.ts"
import * as LiveStream from "../../live/services/LiveStream.ts"
import { DashboardDialog } from "../../presentations/components/Dialogs.ts"
import { Overview } from "../../presentations/components/Overview.ts"
import { PollInspector } from "../../presentations/components/PollInspector.ts"
import { PollTable } from "../../presentations/components/PollTable.ts"
import { PollControls } from "../../presentations/services/PollControls.ts"
import { AppRoute } from "../../routes.ts"
import { annotated, Attr } from "../../telemetry/Spans.ts"
import { ThemeStorage } from "../../theme/services/ThemeStorage.ts"

const DashboardRoute = AppRoute.subset(["Dashboard"])

const DashboardProps = Schema.Struct({ route: DashboardRoute })

class CreatePresentation extends Command.Service<CreatePresentation>()("dashboard/CreatePresentation", {
  args: { title: Schema.String },
  success: ActionResult,
  invalidates: () => [GetPresentations]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeApiClient

      return ({ title }) => client.facilitator.createPresentation({ payload: { title } }).pipe(toActionResult)
    })
  )
}

class RenamePresentation extends Command.Service<RenamePresentation>()("dashboard/RenamePresentation", {
  args: { presentationId: PresentationId, title: Schema.String },
  success: ActionResult,
  invalidates: () => [GetPresentations]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeApiClient

      return ({ presentationId, title }) =>
        client.facilitator
          .renamePresentation({ params: { presentationId }, payload: { title } })
          .pipe(toActionResult, annotated({ [Attr.presentationId]: presentationId }))
    })
  )
}

class DeletePresentation extends Command.Service<DeletePresentation>()("dashboard/DeletePresentation", {
  args: { presentationId: PresentationId },
  success: ActionResult,
  invalidates: () => [GetPresentations]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeApiClient

      return ({ presentationId }) =>
        client.facilitator
          .deletePresentation({ params: { presentationId } })
          .pipe(toActionResult, annotated({ [Attr.presentationId]: presentationId }))
    })
  )
}

class AddMultipleChoicePoll extends Command.Service<AddMultipleChoicePoll>()("dashboard/AddMultipleChoicePoll", {
  args: { presentationId: PresentationId, question: Schema.String, options: Schema.Array(Schema.String) },
  success: ActionResult,
  invalidates: () => [GetPresentations]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeApiClient

      return ({ presentationId, question, options }) =>
        client.facilitator
          .addMultipleChoicePoll({ params: { presentationId }, payload: { question, options } })
          .pipe(toActionResult, annotated({ [Attr.presentationId]: presentationId, [Attr.pollKind]: "multipleChoice" }))
    })
  )
}

class AddWordCloudPoll extends Command.Service<AddWordCloudPoll>()("dashboard/AddWordCloudPoll", {
  args: { presentationId: PresentationId, question: Schema.String },
  success: ActionResult,
  invalidates: () => [GetPresentations]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeApiClient

      return ({ presentationId, question }) =>
        client.facilitator
          .addWordCloudPoll({ params: { presentationId }, payload: { question } })
          .pipe(toActionResult, annotated({ [Attr.presentationId]: presentationId, [Attr.pollKind]: "wordCloud" }))
    })
  )
}

class EditPoll extends Command.Service<EditPoll>()("dashboard/EditPoll", {
  args: { pollId: PollId, question: Schema.String, options: Schema.Array(Schema.String) },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeApiClient

      return ({ pollId, question, options }) =>
        client.facilitator
          .editPoll({ params: { pollId }, payload: { question, options } })
          .pipe(toActionResult, annotated({ [Attr.pollId]: pollId }))
    })
  )
}

class DeletePoll extends Command.Service<DeletePoll>()("dashboard/DeletePoll", {
  args: { pollId: PollId },
  success: ActionResult,
  invalidates: () => [GetPresentations]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeApiClient

      return ({ pollId }) =>
        client.facilitator.deletePoll({ params: { pollId } }).pipe(toActionResult, annotated({ [Attr.pollId]: pollId }))
    })
  )
}

class ReorderPolls extends Command.Service<ReorderPolls>()("dashboard/ReorderPolls", {
  args: { presentationId: PresentationId, pollIds: Schema.Array(PollId) },
  success: ActionResult,
  invalidates: () => [GetPresentations]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeApiClient

      return ({ presentationId, pollIds }) =>
        client.facilitator
          .reorderPolls({ params: { presentationId }, payload: { pollIds } })
          .pipe(toActionResult, annotated({ [Attr.presentationId]: presentationId }))
    })
  )
}

class ClearResponses extends Command.Service<ClearResponses>()("dashboard/ClearResponses", {
  args: { pollId: PollId },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeApiClient

      return ({ pollId }) =>
        client.facilitator
          .clearResponses({ params: { pollId } })
          .pipe(toActionResult, annotated({ [Attr.pollId]: pollId }))
    })
  )
}

class SetHiddenResults extends Command.Service<SetHiddenResults>()("dashboard/SetHiddenResults", {
  args: { pollId: PollId, hiddenResults: Schema.Boolean },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeApiClient

      return ({ pollId, hiddenResults }) =>
        client.facilitator
          .setHiddenResults({ params: { pollId }, payload: { hiddenResults } })
          .pipe(toActionResult, annotated({ [Attr.pollId]: pollId }))
    })
  )
}

/**
 * Replaces the Join Code, which signs every Participant out until they join
 * again with the new one. Presenter Views get the new code over their live
 * streams.
 */
class ChangeJoinCode extends Command.Service<ChangeJoinCode>()("dashboard/ChangeJoinCode", {
  args: { joinCode: Schema.String },
  success: ActionResult,
  invalidates: () => [GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeApiClient
      // Never record the Join Code itself.
      return ({ joinCode }) => client.facilitator.changeJoinCode({ payload: { joinCode } }).pipe(toActionResult)
    })
  )
}

class ActivatePoll extends Command.Service<ActivatePoll>()("dashboard/ActivatePoll", {
  args: { pollId: PollId },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return ({ pollId }) => polls.activate(pollId)
    })
  )
}

class ClosePoll extends Command.Service<ClosePoll>()("dashboard/ClosePoll", {
  args: { pollId: PollId },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return ({ pollId }) => polls.close(pollId)
    })
  )
}

class RevealResults extends Command.Service<RevealResults>()("dashboard/RevealResults", {
  args: { pollId: PollId },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return ({ pollId }) => polls.revealResults(pollId)
    })
  )
}

class ToggleTheme extends Command.Service<ToggleTheme>()("dashboard/ToggleTheme", {
  args: {},
  success: Theme
}) {
  static readonly layer = this.toLayer(ThemeStorage.useSync((storage) => () => storage.toggle))
}

/**
 * The Facilitators' Dashboard: every Presentation in the sidebar, the
 * showing one's numbers and Polls in the middle, and the selected Poll's
 * live results and controls on the right.
 */
export const DashboardPage = Html.component({
  name: "DashboardPage",
  props: DashboardProps,
  model: DashboardModel,
  message: DashboardMessage,
  queries: {
    presentations: { query: GetPresentations, args: () => ({}) },
    presenter: {
      query: GetPresenter,
      args: ({ props, queries }) => {
        const presentation = showing(queries.presentations, requestedPresentation(props.route))
        return presentation === null ? undefined : { presentationId: presentation.id }
      }
    }
  }
})
  .make({
    init: ($) => {
      const model = (dialog: Dialog | null): DashboardModel => ({
        selectedPollId: null,
        filter: "all",
        renaming: null,
        dialog,
        busy: false,
        error: null,
        presenter: null,
        inspected: null
      })

      // `?new` opens the New Presentation dialog once: dropped from the URL, a reload doesn't reopen it.
      return $.props.route.search.new === true
        ? $.set(model({ _tag: "NewPresentation", title: "" })).run(
          Router.patchSearch(AppRoute, $.props.route, { new: undefined }).pipe(Command.asNoop)
        )
        : model(null)
    },
    update: ($, message) => {
      const busy: DashboardModel = { ...$.model, busy: true, error: null }
      const toPollAction = (result: ActionResult) => DashboardMessage.CompletedPollAction({ result })
      const toDialog = (result: ActionResult) => DashboardMessage.CompletedDialog({ result })
      const withDialog = (dialog: Dialog): DashboardModel => ({ ...$.model, error: null, renaming: null, dialog })
      const updateForm = (change: Partial<Extract<Dialog, { _tag: "PollForm" }>>): DashboardModel =>
        $.model.dialog?._tag === "PollForm" ? { ...$.model, dialog: { ...$.model.dialog, ...change } } : $.model

      switch (message._tag) {
        case "ClickedSelectPoll":
          return message.pollId === $.model.selectedPollId ? $.model : { ...$.model, selectedPollId: message.pollId }
        case "ClickedFilter":
          return { ...$.model, filter: message.filter }
        case "ClickedToggleTheme":
          return $.run(Command.map(ToggleTheme.make({}), (theme) => DashboardMessage.CompletedToggleTheme({ theme })))
        case "CompletedToggleTheme":
          return $.model
        case "ClickedNewPresentation":
          return withDialog({ _tag: "NewPresentation", title: "" })
        case "ChangedNewTitle":
          return $.model.dialog?._tag === "NewPresentation"
            ? { ...$.model, dialog: { ...$.model.dialog, title: message.value } }
            : $.model
        case "ClickedRename":
          return {
            ...$.model,
            error: null,
            dialog: null,
            renaming: { presentationId: message.presentationId, title: message.title }
          }
        case "ChangedRenameTitle":
          return $.model.renaming === null
            ? $.model
            : { ...$.model, renaming: { ...$.model.renaming, title: message.value } }
        case "SubmittedRename":
          return $.model.renaming === null
            ? $.model
            : $.set(busy).run(
              Command.map(
                RenamePresentation.make($.model.renaming),
                (result) => DashboardMessage.CompletedRename({ result })
              )
            )
        case "ClickedAddPoll":
          return withDialog({
            _tag: "PollForm",
            presentationId: message.presentationId,
            pollId: null,
            kind: message.kind,
            question: "",
            options: "",
            optionsLocked: false
          })
        case "ClickedEditPoll":
          return withDialog({
            _tag: "PollForm",
            presentationId: message.poll.presentationId,
            pollId: message.poll.id,
            kind: message.poll.kind,
            question: message.poll.question,
            options: message.poll.options,
            optionsLocked: message.poll.kind === "multipleChoice" && message.poll.responseCount > 0
          })
        case "ChangedPollKind":
          return updateForm({ kind: message.kind })
        case "ChangedPollQuestion":
          return updateForm({ question: message.value })
        case "ChangedPollOptions":
          return updateForm({ options: message.value })
        case "SubmittedDialog": {
          const dialog = $.model.dialog
          if (dialog === null) return $.model
          switch (dialog._tag) {
            case "NewPresentation":
              return $.set(busy).run(Command.map(CreatePresentation.make({ title: dialog.title }), toDialog))
            case "PollForm":
              return $.set(busy).run(Command.map(pollFormCommand(dialog), toDialog))
            case "Confirm":
              return $.set(busy).run(Command.map(destructiveCommand(dialog.pending), toDialog))
            case "JoinCode":
              return $.set(busy).run(Command.map(ChangeJoinCode.make({ joinCode: dialog.joinCode }), toDialog))
          }
        }
        case "ClickedActivatePoll":
          return $.set(busy).run(Command.map(ActivatePoll.make({ pollId: message.pollId }), toPollAction))
        case "ClickedClosePoll":
          return $.set(busy).run(Command.map(ClosePoll.make({ pollId: message.pollId }), toPollAction))
        case "ClickedHiddenResults":
          return $.set(busy).run(
            Command.map(
              SetHiddenResults.make({ pollId: message.pollId, hiddenResults: message.hiddenResults }),
              toPollAction
            )
          )
        case "ClickedRevealResults":
          return $.set(busy).run(Command.map(RevealResults.make({ pollId: message.pollId }), toPollAction))
        case "ClickedMovePoll":
          return $.set(busy).run(
            Command.map(
              ReorderPolls.make({ presentationId: message.presentationId, pollIds: message.pollIds }),
              toPollAction
            )
          )
        case "ClickedDestructive":
          return withDialog({ _tag: "Confirm", pending: message.pending })
        case "ClickedChangeJoinCode":
          return withDialog({ _tag: "JoinCode", joinCode: message.joinCode })
        case "ChangedJoinCode":
          return $.model.dialog?._tag === "JoinCode"
            ? { ...$.model, dialog: { ...$.model.dialog, joinCode: message.value } }
            : $.model
        case "ClickedCancel":
          return { ...$.model, renaming: null, dialog: null, error: null }
        case "ClickedDismissError":
          return { ...$.model, error: null }
        case "CompletedPollAction":
          return { ...$.model, busy: false, error: message.result.ok ? null : message.result.error }
        case "CompletedDialog":
          return message.result.ok
            ? { ...$.model, busy: false, dialog: null }
            : { ...$.model, busy: false, error: message.result.error }
        case "CompletedRename":
          return message.result.ok
            ? { ...$.model, busy: false, renaming: null }
            : { ...$.model, busy: false, error: message.result.error }
        case "ReceivedPresenter":
          return LiveStream.isNewer(message.snapshot, sameKey($.model.presenter, message.snapshot.presentationId))
            ? { ...$.model, presenter: message.snapshot }
            : $.model
        case "ReceivedPollResults":
          return $.model.inspected === null ||
              $.model.inspected.pollId !== message.snapshot.pollId ||
              LiveStream.isNewer(message.snapshot, $.model.inspected)
            ? { ...$.model, inspected: message.snapshot }
            : $.model
      }
    },
    subscriptions: ({ props, model, queries }) => {
      const presentation = showing(queries.presentations, requestedPresentation(props.route))
      const poll = presentation === null
        ? null
        : selectedPoll(presentation, withPresenter(model, presentation, queries))
      return [
        presentation !== null &&
        Subscription.make(
          "presentation",
          presentation.id,
          (presentationId) =>
            LiveStream.presenterSnapshots(PresentationId.make(presentationId)).pipe(
              Stream.map((snapshot) => DashboardMessage.ReceivedPresenter({ snapshot }))
            )
        ),
        poll !== null &&
        Subscription.make("poll", poll.id, (pollId) =>
          LiveStream.pollSnapshots(PollId.make(pollId)).pipe(
            Stream.map((snapshot) => DashboardMessage.ReceivedPollResults({ snapshot }))
          ))
      ]
    },
    view: (h, stored) => {
      const presentations = latestValue(h.queries.presentations)
      const presentation = presentations === null
        ? null
        : currentPresentation(presentations, requestedPresentation(h.props.route))
      // The newest Presenter snapshot, from the live stream or the refetch after a change, so the
      // Join Code and every Poll's status are current even when the stream missed a snapshot.
      const model = presentation === null ? stored : withPresenter(stored, presentation, h.queries)
      const presenter = model.presenter
      const poll = presentation === null ? null : selectedPoll(presentation, model)

      // A failed refetch of the Presenter snapshot shows too: the Join Code may be out of date.
      const refreshFailed = refreshFailure(h.queries.presentations) ??
        (presentation === null ? null : failureMessage(h.queries.presenter))

      const main = matchLoadable(h.queries.presentations, {
        onLoading: () => h.p.class("p-7 text-subtle-foreground").children("Loading…"),
        onFailure: (message) => h.p.class("p-7 text-destructive").attr("role", "alert").children(message),
        onValue: () =>
          presentation === null
            ? emptyState(h)
            : h.div
              .class("min-h-0 flex-1 overflow-auto xl:grid xl:grid-cols-[minmax(0,1fr)_380px] xl:overflow-hidden")
              .children(
                h.main
                  .class("hero-glow min-w-0 px-7 pt-6 pb-10 xl:overflow-auto")
                  .children(
                    Overview(h, { presentation, model, presenter }),
                    PollTable(h, { presentation, model, selected: poll })
                  ),
                poll === null ? null : PollInspector(h, { presentation, poll, model })
              )
      })

      return h.div.children(
        AppShell(h, {
          section: "presentations",
          presentations,
          currentPresentationId: presentation?.id ?? null,
          crumbs: presentation === null ? ["Presentations"] : ["Presentations", presentation.title],
          onToggleTheme: DashboardMessage.ClickedToggleTheme(),
          onNewPresentation: DashboardMessage.ClickedNewPresentation(),
          actions: presentation === null
            ? []
            : [
              h.a
                .class(button("primary"))
                .attr("href", AppRoute.Present.href({ params: { presentationId: presentation.id } }))
                .children(Icon(h, "play").class("size-3.5 fill-current stroke-0"), "Present")
            ],
          children: [refreshFailed === null ? null : StaleBanner(h, refreshFailed), main]
        }),
        DashboardDialog(h, model)
      )
    }
  })
  .pipe(
    Component.provide([
      GetPresentations.layer,
      GetPresenter.layer,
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
      Layer.mergeAll(ActivatePoll.layer, ClosePoll.layer, RevealResults.layer).pipe(Layer.provide(PollControls.layer)),
      ToggleTheme.layer.pipe(Layer.provide(ThemeStorage.layer)),
      LiveStream.LiveStreamLayer
    ])
  )

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** The Presentation the URL asks for (`?presentation=<id>`), if it names one. */
function requestedPresentation(route: typeof DashboardRoute.Type): PresentationId | null {
  return route.search.presentation ?? null
}

/** The Presentation showing, once the list has loaded. A failed refetch keeps the last list. */
function showing(
  presentations: AsyncResult.AsyncResult<ReadonlyArray<Presentation>, unknown>,
  requested: PresentationId | null
): Presentation | null {
  const loaded = latestValue(presentations)
  return loaded === null ? null : currentPresentation(loaded, requested)
}

/**
 * The model with its Presenter snapshot replaced by the newest of the live
 * stream's and the `presenter` query's for `presentation`. A command refetches
 * the query, so a missed or late live snapshot can't leave a Poll's status stale.
 */
function withPresenter(
  model: DashboardModel,
  presentation: Presentation,
  queries: { readonly presenter: AsyncResult.AsyncResult<PresenterSnapshot | null, unknown> }
): DashboardModel {
  const presenter = LiveStream.newest(latestValue(queries.presenter), sameKey(model.presenter, presentation.id))
  return presenter === model.presenter ? model : { ...model, presenter }
}

/** The current snapshot when it belongs to `presentationId`, so another Presentation's revision doesn't win. */
function sameKey<A extends { readonly presentationId: PresentationId }>(
  current: A | null,
  presentationId: PresentationId
) {
  return current !== null && current.presentationId === presentationId ? current : null
}

function emptyState(h: Html.H<DashboardMessage>) {
  return h.main.class("hero-glow flex flex-1 items-center justify-center p-7").children(
    h.div.class("flex max-w-sm flex-col items-center gap-3 text-center").children(
      h.p.class("eyebrow").children("getting started"),
      h.h1.class("text-xl font-semibold tracking-tight").children("No Presentations yet"),
      h.p
        .class("text-muted-foreground")
        .children("A Presentation holds the Polls you run during one talk or workshop."),
      h.button
        .class(button("primary"), "mt-2")
        .attr("type", "button")
        .on("click", () => DashboardMessage.ClickedNewPresentation())
        .children(Icon(h, "plus").class("size-3.5"), "New Presentation")
    )
  )
}

function pollFormCommand(form: Extract<Dialog, { _tag: "PollForm" }>) {
  if (form.pollId !== null) {
    return EditPoll.make({ pollId: form.pollId, question: form.question, options: parseOptions(form.options) })
  }
  return form.kind === "wordCloud"
    ? AddWordCloudPoll.make({ presentationId: form.presentationId, question: form.question })
    : AddMultipleChoicePoll.make({
      presentationId: form.presentationId,
      question: form.question,
      options: parseOptions(form.options)
    })
}

function destructiveCommand(pending: PendingConfirmation) {
  switch (pending.action) {
    case "deletePresentation":
      return DeletePresentation.make({ presentationId: pending.presentationId })
    case "deletePoll":
      return DeletePoll.make({ pollId: pending.pollId })
    case "clearResponses":
      return ClearResponses.make({ pollId: pending.pollId })
  }
}
