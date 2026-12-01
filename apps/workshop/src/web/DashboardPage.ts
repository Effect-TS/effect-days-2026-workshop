import { Command, Component, UiSchema } from "@effect/ui"
import { Html } from "@effect/ui/html"
import { livePollSnippet, PollId, PollKind, PresentationId, type Poll, type Presentation } from "@workshop/domain"
import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import {
  ActionResult,
  ActivatePoll,
  AddMultipleChoicePoll,
  AddWordCloudPoll,
  ClearResponses,
  ClosePoll,
  CopyToClipboard,
  CreatePresentation,
  DeletePoll,
  DeletePresentation,
  EditPoll,
  RenamePresentation,
  ReorderPolls,
  RevealResults,
  SetHiddenResults
} from "./Commands.ts"
import { EMBED_KEYS_PATH } from "./EmbedKeysPage.ts"
import { GetPresentations } from "./Queries.ts"

const PollDraft = Schema.Struct({
  question: Schema.String,
  /** One option label per line. */
  options: Schema.String
})
type PollDraft = typeof PollDraft.Type

/** A destructive action waiting for the Facilitator to confirm it. */
const PendingConfirmation = Schema.Union([
  Schema.Struct({ action: Schema.Literal("deletePresentation"), presentationId: PresentationId }),
  Schema.Struct({ action: Schema.Literals(["deletePoll", "clearResponses"]), pollId: PollId })
])
type PendingConfirmation = typeof PendingConfirmation.Type

const Model = Schema.Struct({
  newTitle: Schema.String,
  /** Unsent Poll forms, keyed by Presentation id. */
  pollDrafts: Schema.Record(Schema.String, PollDraft),
  /** Unsent Word Cloud questions, keyed by Presentation id. */
  wordCloudDrafts: Schema.Record(Schema.String, Schema.String),
  /** The Presentation being renamed, if any. */
  renaming: Schema.NullOr(Schema.Struct({ presentationId: PresentationId, title: Schema.String })),
  /** The Poll being edited, if any. */
  editing: Schema.NullOr(Schema.Struct({ pollId: PollId, kind: PollKind, draft: PollDraft })),
  confirming: Schema.NullOr(PendingConfirmation),
  /** The Poll whose Slidev snippet was just copied, if any. */
  copiedSnippet: Schema.NullOr(PollId),
  busy: Schema.Boolean,
  error: Schema.NullOr(Schema.String)
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  ChangedNewTitle: { value: Schema.String },
  SubmittedNewPresentation: {},
  ChangedPollQuestion: { presentationId: PresentationId, value: Schema.String },
  ChangedPollOptions: { presentationId: PresentationId, value: Schema.String },
  SubmittedPoll: { presentationId: PresentationId },
  ChangedWordCloudQuestion: { presentationId: PresentationId, value: Schema.String },
  SubmittedWordCloudPoll: { presentationId: PresentationId },
  ClickedActivatePoll: { pollId: PollId },
  ClickedClosePoll: { pollId: PollId },
  ClickedHiddenResults: { pollId: PollId, hiddenResults: Schema.Boolean },
  ClickedRevealResults: { pollId: PollId },
  ClickedRename: { presentationId: PresentationId, title: Schema.String },
  ChangedRenameTitle: { value: Schema.String },
  SubmittedRename: {},
  ClickedEditPoll: { pollId: PollId, kind: PollKind, draft: PollDraft },
  ChangedEditQuestion: { value: Schema.String },
  ChangedEditOptions: { value: Schema.String },
  SubmittedEditPoll: {},
  ClickedMovePoll: { presentationId: PresentationId, pollIds: Schema.Array(PollId) },
  ClickedDestructive: { pending: PendingConfirmation },
  ConfirmedDestructive: {},
  ClickedCancel: {},
  ClickedCopySnippet: { pollId: PollId, text: Schema.String },
  CompletedCopySnippet: { pollId: PollId, copied: Schema.Boolean },
  CompletedPollAction: { result: ActionResult },
  CompletedCreatePresentation: { result: ActionResult },
  CompletedAddPoll: { presentationId: PresentationId, result: ActionResult },
  CompletedAddWordCloudPoll: { presentationId: PresentationId, result: ActionResult },
  CompletedEdit: { result: ActionResult }
})

const EMPTY_DRAFT: PollDraft = { question: "", options: "" }

/** The Facilitators' Dashboard: Presentations and their Polls. */
export const DashboardPage = Html.component({
  name: "DashboardPage",
  model: Model,
  message: Message,
  queries: {
    presentations: { query: GetPresentations, args: () => ({}) }
  }
})
  .make({
    init: (): Model => ({
      newTitle: "",
      pollDrafts: {},
      wordCloudDrafts: {},
      renaming: null,
      editing: null,
      confirming: null,
      copiedSnippet: null,
      busy: false,
      error: null
    }),
    update: ($, message) => {
      const busy = { ...$.model, busy: true, error: null }
      const toPollAction = (result: ActionResult) => Message.CompletedPollAction({ result })
      const toEdit = (result: ActionResult) => Message.CompletedEdit({ result })
      switch (message._tag) {
        case "ChangedNewTitle":
          return { ...$.model, newTitle: message.value, error: null }
        case "SubmittedNewPresentation":
          return $.set(busy).run(
            Command.map(CreatePresentation.make({ title: $.model.newTitle }), (result) =>
              Message.CompletedCreatePresentation({ result })
            )
          )
        case "ChangedPollQuestion":
          return updateDraft($.model, message.presentationId, { question: message.value })
        case "ChangedPollOptions":
          return updateDraft($.model, message.presentationId, { options: message.value })
        case "SubmittedPoll": {
          const draft = draftFor($.model, message.presentationId)
          return $.set(busy).run(
            Command.map(
              AddMultipleChoicePoll.make({
                presentationId: message.presentationId,
                question: draft.question,
                options: parseOptions(draft.options)
              }),
              (result) => Message.CompletedAddPoll({ presentationId: message.presentationId, result })
            )
          )
        }
        case "ChangedWordCloudQuestion":
          return {
            ...$.model,
            error: null,
            wordCloudDrafts: { ...$.model.wordCloudDrafts, [String(message.presentationId)]: message.value }
          }
        case "SubmittedWordCloudPoll":
          return $.set(busy).run(
            Command.map(
              AddWordCloudPoll.make({
                presentationId: message.presentationId,
                question: $.model.wordCloudDrafts[String(message.presentationId)] ?? ""
              }),
              (result) => Message.CompletedAddWordCloudPoll({ presentationId: message.presentationId, result })
            )
          )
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
        case "ClickedRename":
          return {
            ...$.model,
            editing: null,
            confirming: null,
            error: null,
            renaming: { presentationId: message.presentationId, title: message.title }
          }
        case "ChangedRenameTitle":
          return $.model.renaming === null
            ? $.model
            : { ...$.model, renaming: { ...$.model.renaming, title: message.value } }
        case "SubmittedRename":
          return $.model.renaming === null
            ? $.model
            : $.set(busy).run(Command.map(RenamePresentation.make($.model.renaming), toEdit))
        case "ClickedEditPoll":
          return {
            ...$.model,
            renaming: null,
            confirming: null,
            error: null,
            editing: { pollId: message.pollId, kind: message.kind, draft: message.draft }
          }
        case "ChangedEditQuestion":
          return $.model.editing === null
            ? $.model
            : {
                ...$.model,
                editing: { ...$.model.editing, draft: { ...$.model.editing.draft, question: message.value } }
              }
        case "ChangedEditOptions":
          return $.model.editing === null
            ? $.model
            : {
                ...$.model,
                editing: { ...$.model.editing, draft: { ...$.model.editing.draft, options: message.value } }
              }
        case "SubmittedEditPoll": {
          const editing = $.model.editing
          return editing === null
            ? $.model
            : $.set(busy).run(
                Command.map(
                  EditPoll.make({
                    pollId: editing.pollId,
                    question: editing.draft.question,
                    options: parseOptions(editing.draft.options)
                  }),
                  toEdit
                )
              )
        }
        case "ClickedMovePoll":
          return $.set(busy).run(
            Command.map(
              ReorderPolls.make({ presentationId: message.presentationId, pollIds: message.pollIds }),
              toPollAction
            )
          )
        case "ClickedDestructive":
          return { ...$.model, renaming: null, editing: null, error: null, confirming: message.pending }
        case "ConfirmedDestructive":
          return $.model.confirming === null
            ? $.model
            : $.set({ ...busy, confirming: null }).run(
                Command.map(destructiveCommand($.model.confirming), toPollAction)
              )
        case "ClickedCancel":
          return { ...$.model, renaming: null, editing: null, confirming: null, error: null }
        case "ClickedCopySnippet":
          return $.run(
            Command.map(CopyToClipboard.make({ text: message.text }), (copied) =>
              Message.CompletedCopySnippet({ pollId: message.pollId, copied })
            )
          )
        case "CompletedCopySnippet":
          return message.copied
            ? { ...$.model, error: null, copiedSnippet: message.pollId }
            : { ...$.model, error: "Couldn't copy. Select the snippet and copy it by hand." }
        case "CompletedPollAction":
          return { ...$.model, busy: false, error: message.result.ok ? null : message.result.error }
        case "CompletedEdit":
          return message.result.ok
            ? { ...$.model, busy: false, renaming: null, editing: null }
            : { ...$.model, busy: false, error: message.result.error }
        case "CompletedCreatePresentation":
          return message.result.ok
            ? { ...$.model, busy: false, newTitle: "" }
            : { ...$.model, busy: false, error: message.result.error }
        case "CompletedAddPoll": {
          if (!message.result.ok) {
            return { ...$.model, busy: false, error: message.result.error }
          }
          const { [String(message.presentationId)]: _sent, ...pollDrafts } = $.model.pollDrafts
          return { ...$.model, busy: false, pollDrafts }
        }
        case "CompletedAddWordCloudPoll": {
          if (!message.result.ok) {
            return { ...$.model, busy: false, error: message.result.error }
          }
          const { [String(message.presentationId)]: _sent, ...wordCloudDrafts } = $.model.wordCloudDrafts
          return { ...$.model, busy: false, wordCloudDrafts }
        }
      }
    },
    view: (h, model) => {
      const disabledAttr = model.busy ? "" : undefined

      const button = (label: string, message: Message, variant?: "secondary" | "danger") =>
        h.button
          .class(variant === undefined ? "button" : `button ${variant}`)
          .attr("type", "button")
          .attr("disabled", disabledAttr)
          .on("click", () => message)
          .children(label)

      const confirmation = (question: string) =>
        h.div
          .class("confirm")
          .children(
            h.span(question),
            button("Confirm", Message.ConfirmedDestructive(), "danger"),
            button("Cancel", Message.ClickedCancel(), "secondary")
          )

      const isConfirming = (pending: PendingConfirmation) =>
        model.confirming !== null &&
        model.confirming.action === pending.action &&
        ("pollId" in pending
          ? "pollId" in model.confirming && model.confirming.pollId === pending.pollId
          : "presentationId" in model.confirming && model.confirming.presentationId === pending.presentationId)

      const pollForm = (options: {
        readonly id: string
        readonly title: string
        readonly draft: PollDraft
        readonly submitLabel: string
        readonly onSubmit: Message
        readonly onQuestion: (value: string) => Message
        /** Absent for a Word Cloud Poll, which has no options. */
        readonly onOptions?: ((value: string) => Message) | undefined
        readonly onCancel?: Message
      }) =>
        h.form
          .class(options.onCancel === undefined ? "add-poll" : "edit-poll")
          .on("submit", () => options.onSubmit)
          .children(
            h.h3(options.title),
            h.div.class("field").children(
              h.label.attr("for", `question-${options.id}`).children("Question"),
              h.input
                .attr("id", `question-${options.id}`)
                .attr("type", "text")
                .value(options.draft.question)
                .on("input", ({ value }) => options.onQuestion(value))
            ),
            options.onOptions === undefined
              ? null
              : h.div.class("field").children(
                  h.label.attr("for", `options-${options.id}`).children("Options (2 to 10, one per line)"),
                  h.textarea
                    .attr("id", `options-${options.id}`)
                    .attr("rows", "4")
                    .value(options.draft.options)
                    .on("input", ({ value }) => options.onOptions!(value))
                ),
            h.div
              .class("actions")
              .children(
                h.button
                  .class("button")
                  .attr("type", "submit")
                  .attr("disabled", disabledAttr)
                  .children(options.submitLabel),
                options.onCancel === undefined ? null : button("Cancel", options.onCancel, "secondary")
              )
          )

      const renderPoll = (presentation: Presentation, poll: Poll, index: number) => {
        const pollIds = presentation.polls.map((p) => p.id)
        const deletePoll: PendingConfirmation = { action: "deletePoll", pollId: poll.id }
        const clearResponses: PendingConfirmation = { action: "clearResponses", pollId: poll.id }
        const snippet = livePollSnippet(location.origin, poll.id)

        if (model.editing !== null && model.editing.pollId === poll.id) {
          return h.li.class("poll").children(
            pollForm({
              id: `poll-${poll.id}`,
              title: "Edit Poll",
              draft: model.editing.draft,
              submitLabel: "Save",
              onSubmit: Message.SubmittedEditPoll(),
              onQuestion: (value) => Message.ChangedEditQuestion({ value }),
              onOptions:
                model.editing.kind === "wordCloud" ? undefined : (value) => Message.ChangedEditOptions({ value }),
              onCancel: Message.ClickedCancel()
            }),
            poll.responseCount > 0 && poll.kind === "multipleChoice"
              ? h.p
                  .class("notice")
                  .children("This Poll has Responses, so only its question can change until you Clear Responses.")
              : null
          )
        }

        return h.li.class("poll").children(
          h.div
            .class("poll-heading")
            .children(
              h.div.class("poll-question").children(poll.question),
              poll.kind === "wordCloud" ? h.span.class("poll-kind").children("Word Cloud") : null,
              h.span.class(`status status-${poll.status}`).children(statusLabel(poll.status))
            ),
          h.ol.class("poll-options").children(...poll.options.map((option) => h.li(option.label))),
          h.p.class("response-count").children(responseCountLabel(poll.responseCount)),
          h.div
            .class("hidden-results")
            .children(
              h.span.children(`Hidden Results: ${hiddenResultsLabel(poll)}`),
              button(
                poll.hiddenResults ? "Turn off" : "Turn on",
                Message.ClickedHiddenResults({ pollId: poll.id, hiddenResults: !poll.hiddenResults }),
                "secondary"
              ),
              poll.hiddenResults && !poll.resultsRevealed
                ? button("Reveal results", Message.ClickedRevealResults({ pollId: poll.id }))
                : null
            ),
          h.div
            .class("actions")
            .children(
              poll.status === "active"
                ? button("Close", Message.ClickedClosePoll({ pollId: poll.id }), "secondary")
                : button(
                    poll.status === "closed" ? "Reopen" : "Activate",
                    Message.ClickedActivatePoll({ pollId: poll.id })
                  ),
              h.a.attr("href", resultsPath(poll.id)).children("Results")
            ),
          h.div.class("live-poll-snippet").children(
            h.label.attr("for", `snippet-${poll.id}`).children("Slidev snippet"),
            h.input
              .class("snippet")
              .attr("id", `snippet-${poll.id}`)
              .attr("type", "text")
              .attr("readonly", "")
              .value(snippet),
            h.button
              .class("button secondary")
              .attr("type", "button")
              .on("click", () => Message.ClickedCopySnippet({ pollId: poll.id, text: snippet }))
              .children(model.copiedSnippet === poll.id ? "Copied" : "Copy")
          ),
          h.div.class("actions").children(
            button(
              "Edit",
              Message.ClickedEditPoll({
                pollId: poll.id,
                kind: poll.kind,
                draft: { question: poll.question, options: poll.options.map((option) => option.label).join("\n") }
              }),
              "secondary"
            ),
            index > 0
              ? button(
                  "Move up",
                  Message.ClickedMovePoll({
                    presentationId: presentation.id,
                    pollIds: swap(pollIds, index, index - 1)
                  }),
                  "secondary"
                )
              : null,
            index < pollIds.length - 1
              ? button(
                  "Move down",
                  Message.ClickedMovePoll({
                    presentationId: presentation.id,
                    pollIds: swap(pollIds, index, index + 1)
                  }),
                  "secondary"
                )
              : null,
            poll.responseCount > 0
              ? button("Clear Responses", Message.ClickedDestructive({ pending: clearResponses }), "secondary")
              : null,
            button("Delete", Message.ClickedDestructive({ pending: deletePoll }), "danger")
          ),
          isConfirming(clearResponses)
            ? confirmation(`Clear ${responseCountLabel(poll.responseCount)}? This can't be undone.`)
            : null,
          isConfirming(deletePoll) ? confirmation("Delete this Poll and its Responses?") : null
        )
      }

      const renderPresentation = (presentation: Presentation) => {
        const draft = draftFor(model, presentation.id)
        const deletePresentation: PendingConfirmation = {
          action: "deletePresentation",
          presentationId: presentation.id
        }
        const heading =
          model.renaming !== null && model.renaming.presentationId === presentation.id
            ? h.form
                .class("rename")
                .on("submit", () => Message.SubmittedRename())
                .children(
                  h.div.class("field").children(
                    h.label.attr("for", `title-${presentation.id}`).children("Title"),
                    h.input
                      .attr("id", `title-${presentation.id}`)
                      .attr("type", "text")
                      .value(model.renaming.title)
                      .on("input", ({ value }) => Message.ChangedRenameTitle({ value }))
                  ),
                  h.div
                    .class("actions")
                    .children(
                      h.button.class("button").attr("type", "submit").attr("disabled", disabledAttr).children("Save"),
                      button("Cancel", Message.ClickedCancel(), "secondary")
                    )
                )
            : h.div
                .class("presentation-heading")
                .children(
                  h.h2(presentation.title),
                  h.div
                    .class("actions")
                    .children(
                      button(
                        "Rename",
                        Message.ClickedRename({ presentationId: presentation.id, title: presentation.title }),
                        "secondary"
                      ),
                      h.a.class("button").attr("href", presentPath(presentation.id)).children("Present"),
                      button("Delete", Message.ClickedDestructive({ pending: deletePresentation }), "danger")
                    )
                )

        return h.section.class("card presentation").children(
          heading,
          isConfirming(deletePresentation)
            ? confirmation("Delete this Presentation with all its Polls and their Responses?")
            : null,
          presentation.polls.length === 0
            ? h.p.class("notice").children("No Polls yet.")
            : h.ol
                .class("polls")
                .children(...presentation.polls.map((poll, index) => renderPoll(presentation, poll, index))),
          pollForm({
            id: String(presentation.id),
            title: "Add a Multiple Choice Poll",
            draft,
            submitLabel: "Add Poll",
            onSubmit: Message.SubmittedPoll({ presentationId: presentation.id }),
            onQuestion: (value) => Message.ChangedPollQuestion({ presentationId: presentation.id, value }),
            onOptions: (value) => Message.ChangedPollOptions({ presentationId: presentation.id, value })
          }),
          pollForm({
            id: `word-cloud-${presentation.id}`,
            title: "Add a Word Cloud Poll",
            draft: { question: model.wordCloudDrafts[String(presentation.id)] ?? "", options: "" },
            submitLabel: "Add Word Cloud Poll",
            onSubmit: Message.SubmittedWordCloudPoll({ presentationId: presentation.id }),
            onQuestion: (value) => Message.ChangedWordCloudQuestion({ presentationId: presentation.id, value })
          })
        )
      }

      const presentations = AsyncResult.match(h.queries.presentations, {
        onInitial: () => h.div.class("card").children("Loading..."),
        onFailure: () => h.div.class("card").children("The API is unavailable."),
        onSuccess: ({ value }) =>
          value.length === 0
            ? h.div.class("card").children(h.p.class("notice").children("No Presentations yet."))
            : h.div(...value.map(renderPresentation))
      })

      return h.div.class("container").children(
        h.header.class("header").children(h.h1("Dashboard"), h.a.attr("href", EMBED_KEYS_PATH).children("Embed Keys")),
        model.error !== null ? h.div.class("error").children(model.error) : null,
        h.form
          .class("card")
          .on("submit", () => Message.SubmittedNewPresentation())
          .children(
            h.h2("New Presentation"),
            h.div.class("field").children(
              h.label.attr("for", "new-title").children("Title"),
              h.input
                .attr("id", "new-title")
                .attr("type", "text")
                .value(model.newTitle)
                .on("input", ({ value }) => Message.ChangedNewTitle({ value }))
            ),
            h.button
              .class("button")
              .attr("type", "submit")
              .attr("disabled", disabledAttr)
              .children("Create Presentation")
          ),
        presentations
      )
    }
  })
  .pipe(
    Component.provide([
      GetPresentations.layer,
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
      SetHiddenResults.layer,
      RevealResults.layer,
      CopyToClipboard.layer
    ])
  )

/** The full-screen Presenter View of one Presentation. */
export function presentPath(presentationId: PresentationId): string {
  return `/dashboard/presentations/${presentationId}/present`
}

/** The Dashboard's results page for one Poll. */
export function resultsPath(pollId: PollId): string {
  return `/dashboard/polls/${pollId}/results`
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

type Message = typeof Message.Type

function draftFor(model: Model, presentationId: PresentationId): PollDraft {
  return model.pollDrafts[String(presentationId)] ?? EMPTY_DRAFT
}

function updateDraft(model: Model, presentationId: PresentationId, change: Partial<PollDraft>): Model {
  const key = String(presentationId)
  return {
    ...model,
    error: null,
    pollDrafts: { ...model.pollDrafts, [key]: { ...draftFor(model, presentationId), ...change } }
  }
}

/** One label per non-blank line. The server trims and validates them. */
function parseOptions(text: string): ReadonlyArray<string> {
  return text.split("\n").filter((line) => line.trim().length > 0)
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

function swap<A>(items: ReadonlyArray<A>, i: number, j: number): ReadonlyArray<A> {
  const copy = [...items]
  ;[copy[i], copy[j]] = [copy[j]!, copy[i]!]
  return copy
}

function statusLabel(status: Poll["status"]): string {
  switch (status) {
    case "draft":
      return "Draft"
    case "active":
      return "Active"
    case "closed":
      return "Closed"
  }
}

function hiddenResultsLabel(poll: Poll): string {
  if (!poll.hiddenResults) return "off"
  return poll.resultsRevealed ? "on, revealed" : "on, not revealed yet"
}

function responseCountLabel(count: number): string {
  return count === 1 ? "1 Response" : `${count} Responses`
}
