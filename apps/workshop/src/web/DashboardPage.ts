import { Command, Component, UiSchema } from "@effect/ui"
import { Html } from "@effect/ui/html"
import { PollId, PresentationId, type Poll, type Presentation } from "@workshop/domain"
import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { ActionResult, ActivatePoll, AddMultipleChoicePoll, ClosePoll, CreatePresentation } from "./Commands.ts"
import { GetPresentations } from "./Queries.ts"

const PollDraft = Schema.Struct({
  question: Schema.String,
  /** One option label per line. */
  options: Schema.String
})
type PollDraft = typeof PollDraft.Type

const Model = Schema.Struct({
  newTitle: Schema.String,
  /** Unsent Poll forms, keyed by Presentation id. */
  pollDrafts: Schema.Record(Schema.String, PollDraft),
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
  ClickedActivatePoll: { pollId: PollId },
  ClickedClosePoll: { pollId: PollId },
  CompletedPollAction: { result: ActionResult },
  CompletedCreatePresentation: { result: ActionResult },
  CompletedAddPoll: { presentationId: PresentationId, result: ActionResult }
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
    init: (): Model => ({ newTitle: "", pollDrafts: {}, busy: false, error: null }),
    update: ($, message) => {
      switch (message._tag) {
        case "ChangedNewTitle":
          return { ...$.model, newTitle: message.value, error: null }
        case "SubmittedNewPresentation":
          return $.set({ ...$.model, busy: true, error: null }).run(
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
          return $.set({ ...$.model, busy: true, error: null }).run(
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
        case "ClickedActivatePoll":
          return $.set({ ...$.model, busy: true, error: null }).run(
            Command.map(ActivatePoll.make({ pollId: message.pollId }), (result) =>
              Message.CompletedPollAction({ result })
            )
          )
        case "ClickedClosePoll":
          return $.set({ ...$.model, busy: true, error: null }).run(
            Command.map(ClosePoll.make({ pollId: message.pollId }), (result) => Message.CompletedPollAction({ result }))
          )
        case "CompletedPollAction":
          return { ...$.model, busy: false, error: message.result.ok ? null : message.result.error }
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
      }
    },
    view: (h, model) => {
      const disabledAttr = model.busy ? "" : undefined

      const renderPoll = (poll: Poll) =>
        h.li.class("poll").children(
          h.div
            .class("poll-heading")
            .children(
              h.div.class("poll-question").children(poll.question),
              h.span.class(`status status-${poll.status}`).children(poll.status)
            ),
          h.ol.class("poll-options").children(...poll.options.map((option) => h.li(option.label))),
          h.div.class("actions").children(
            poll.status === "active"
              ? h.button
                  .class("button secondary")
                  .attr("type", "button")
                  .attr("disabled", disabledAttr)
                  .on("click", () => Message.ClickedClosePoll({ pollId: poll.id }))
                  .children("Close")
              : h.button
                  .class("button")
                  .attr("type", "button")
                  .attr("disabled", disabledAttr)
                  .on("click", () => Message.ClickedActivatePoll({ pollId: poll.id }))
                  .children("Activate"),
            h.a.attr("href", resultsPath(poll.id)).children("Results")
          )
        )

      const renderPresentation = (presentation: Presentation) => {
        const draft = draftFor(model, presentation.id)
        const fieldId = (name: string) => `${name}-${presentation.id}`
        return h.section.class("card presentation").children(
          h.h2(presentation.title),
          presentation.polls.length === 0
            ? h.p.class("notice").children("No Polls yet.")
            : h.ol.class("polls").children(...presentation.polls.map(renderPoll)),
          h.form
            .class("add-poll")
            .on("submit", () => Message.SubmittedPoll({ presentationId: presentation.id }))
            .children(
              h.h3("Add a Multiple Choice Poll"),
              h.div.class("field").children(
                h.label.attr("for", fieldId("question")).children("Question"),
                h.input
                  .attr("id", fieldId("question"))
                  .attr("type", "text")
                  .value(draft.question)
                  .on("input", ({ value }) => Message.ChangedPollQuestion({ presentationId: presentation.id, value }))
              ),
              h.div.class("field").children(
                h.label.attr("for", fieldId("options")).children("Options (2 to 10, one per line)"),
                h.textarea
                  .attr("id", fieldId("options"))
                  .attr("rows", "4")
                  .value(draft.options)
                  .on("input", ({ value }) => Message.ChangedPollOptions({ presentationId: presentation.id, value }))
              ),
              h.button.class("button").attr("type", "submit").attr("disabled", disabledAttr).children("Add Poll")
            )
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
        h.header.class("header").children(h.h1("Dashboard")),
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
      AddMultipleChoicePoll.layer,
      ActivatePoll.layer,
      ClosePoll.layer
    ])
  )

/** The Dashboard's results page for one Poll. */
export function resultsPath(pollId: PollId): string {
  return `/dashboard/polls/${pollId}/results`
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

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
