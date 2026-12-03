import { Command, Component, Subscription } from "effect/ui"
import { Html } from "effect/ui/html"
import { PollId, presentPath, PresentationId, type Presentation, type PresenterSnapshot } from "@workshop/domain"
import { Option, Stream } from "effect"
import type { AsyncResult } from "effect/reactivity"
import {
  type ActionResult,
  ActivatePoll,
  AddMultipleChoicePoll,
  ChangeJoinCode,
  AddWordCloudPoll,
  ClearResponses,
  ClosePoll,
  CreatePresentation,
  DeletePoll,
  DeletePresentation,
  EditPoll,
  RenamePresentation,
  ReorderPolls,
  RevealResults,
  SetHiddenResults
} from "./Commands.ts"
import { DashboardDialog } from "./dashboard/Dialogs.ts"
import {
  currentPresentation,
  type Dialog,
  Message,
  Model,
  parseOptions,
  type PendingConfirmation,
  Props,
  selectedPoll
} from "./dashboard/Model.ts"
import { Overview } from "./dashboard/Overview.ts"
import { PollInspector } from "./dashboard/PollInspector.ts"
import { PollTable } from "./dashboard/PollTable.ts"
import * as LiveStream from "./LiveStream.ts"
import { GetPresentations, GetPresenter } from "./Queries.ts"
import { ToggleTheme } from "./Theme.ts"
import { appShell } from "./ui/AppShell.ts"
import { icon } from "./ui/Icon.ts"
import { failureMessage, latestValue, matchLoadable, refreshFailure, staleBanner } from "./ui/Loadable.ts"
import { button } from "./ui/Styles.ts"

/**
 * The Facilitators' Dashboard: every Presentation in the sidebar, the
 * showing one's numbers and Polls in the middle, and the selected Poll's
 * live results and controls on the right.
 */
export const DashboardPage = Html.component({
  name: "DashboardPage",
  props: Props,
  model: Model,
  message: Message,
  queries: {
    presentations: { query: GetPresentations, args: () => ({}) },
    presenter: {
      query: GetPresenter,
      args: ({ props, queries }) => {
        const presentation = showing(queries.presentations, props.presentationId)
        return presentation === null ? undefined : { presentationId: presentation.id }
      }
    }
  }
})
  .make({
    init: ($): Model => ({
      selectedPollId: null,
      filter: "all",
      renaming: null,
      dialog: $.props.newPresentation ? { _tag: "NewPresentation", title: "" } : null,
      busy: false,
      error: null,
      presenter: null,
      inspected: null
    }),
    update: ($, message) => {
      const busy: Model = { ...$.model, busy: true, error: null }
      const toPollAction = (result: ActionResult) => Message.CompletedPollAction({ result })
      const toDialog = (result: ActionResult) => Message.CompletedDialog({ result })
      const withDialog = (dialog: Dialog): Model => ({ ...$.model, error: null, renaming: null, dialog })
      const updateForm = (change: Partial<Extract<Dialog, { _tag: "PollForm" }>>): Model =>
        $.model.dialog?._tag === "PollForm" ? { ...$.model, dialog: { ...$.model.dialog, ...change } } : $.model

      switch (message._tag) {
        case "ClickedSelectPoll":
          return message.pollId === $.model.selectedPollId ? $.model : { ...$.model, selectedPollId: message.pollId }
        case "ClickedFilter":
          return { ...$.model, filter: message.filter }
        case "ClickedToggleTheme":
          return $.run(Command.map(ToggleTheme.make({}), (theme) => Message.CompletedToggleTheme({ theme })))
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
                Command.map(RenamePresentation.make($.model.renaming), (result) => Message.CompletedRename({ result }))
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
          return LiveStream.isNewer(
            message.snapshot,
            Option.fromNullishOr(sameKey($.model.presenter, message.snapshot.presentationId))
          )
            ? { ...$.model, presenter: message.snapshot }
            : $.model
        case "ReceivedPollResults":
          return $.model.inspected === null ||
            $.model.inspected.pollId !== message.snapshot.pollId ||
            LiveStream.isNewer(message.snapshot, Option.fromNullishOr($.model.inspected))
            ? { ...$.model, inspected: message.snapshot }
            : $.model
      }
    },
    subscriptions: ({ props, model, queries }) => {
      const presentation = showing(queries.presentations, props.presentationId)
      const poll =
        presentation === null ? null : selectedPoll(presentation, withPresenter(model, presentation, queries))
      return [
        presentation !== null &&
          Subscription.make("presentation", presentation.id, (presentationId) =>
            LiveStream.presenterSnapshots(PresentationId.make(presentationId)).pipe(
              Stream.map((snapshot) => Message.ReceivedPresenter({ snapshot }))
            )
          ),
        poll !== null &&
          Subscription.make("poll", poll.id, (pollId) =>
            LiveStream.pollSnapshots(PollId.make(pollId)).pipe(
              Stream.map((snapshot) => Message.ReceivedPollResults({ snapshot }))
            )
          )
      ]
    },
    view: (h, stored) => {
      const maybePresentations = latestValue(h.queries.presentations)
      const presentations = Option.getOrNull(maybePresentations)
      const presentation = presentations === null ? null : currentPresentation(presentations, h.props.presentationId)
      // The newest Presenter snapshot, from the live stream or the refetch after a change, so the
      // Join Code and every Poll's status are current even when the stream missed a snapshot.
      const model = presentation === null ? stored : withPresenter(stored, presentation, h.queries)
      const presenter = model.presenter
      const poll = presentation === null ? null : selectedPoll(presentation, model)

      // A failed refetch of the Presenter snapshot shows too: the Join Code may be out of date.
      const refreshFailed =
        Option.getOrNull(refreshFailure(h.queries.presentations)) ??
        (presentation === null ? null : Option.getOrNull(failureMessage(h.queries.presenter)))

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
        appShell(h, {
          section: "presentations",
          maybePresentations,
          maybeCurrentPresentationId: Option.fromNullishOr(presentation?.id),
          crumbs: presentation === null ? ["Presentations"] : ["Presentations", presentation.title],
          onToggleTheme: Message.ClickedToggleTheme(),
          onNewPresentation: Message.ClickedNewPresentation(),
          actions:
            presentation === null
              ? []
              : [
                  h.a
                    .class(button("primary"))
                    .attr("href", presentPath(presentation.id))
                    .children(icon(h, "play").class("size-3.5 fill-current stroke-0"), "Present")
                ],
          children: [refreshFailed === null ? null : staleBanner(h, refreshFailed), main]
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
      ActivatePoll.layer,
      ClosePoll.layer,
      ChangeJoinCode.layer,
      SetHiddenResults.layer,
      RevealResults.layer,
      ToggleTheme.layer,
      LiveStream.LiveStreamLayer
    ])
  )

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** The Presentation showing, once the list has loaded. A failed refetch keeps the last list. */
function showing(
  presentations: AsyncResult.AsyncResult<ReadonlyArray<Presentation>, unknown>,
  requested: PresentationId | null
): Presentation | null {
  const loaded = Option.getOrNull(latestValue(presentations))
  return loaded === null ? null : currentPresentation(loaded, requested)
}

/**
 * The model with its Presenter snapshot replaced by the newest of the live
 * stream's and the `presenter` query's for `presentation`. A command refetches
 * the query, so a missed or late live snapshot can't leave a Poll's status stale.
 */
function withPresenter(
  model: Model,
  presentation: Presentation,
  queries: { readonly presenter: AsyncResult.AsyncResult<Option.Option<PresenterSnapshot>, unknown> }
): Model {
  const presenter = Option.getOrNull(
    LiveStream.newest(
      Option.flatten(latestValue(queries.presenter)),
      Option.fromNullishOr(sameKey(model.presenter, presentation.id))
    )
  )
  return presenter === model.presenter ? model : { ...model, presenter }
}

/** The current snapshot when it belongs to `presentationId`, so another Presentation's revision doesn't win. */
function sameKey<A extends { readonly presentationId: PresentationId }>(
  current: A | null,
  presentationId: PresentationId
) {
  return current !== null && current.presentationId === presentationId ? current : null
}

function emptyState(h: Html.H<Message>) {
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
        .on("click", () => Message.ClickedNewPresentation())
        .children(icon(h, "plus").class("size-3.5"), "New Presentation")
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
