import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import {
  MAX_ENTRY_LENGTH,
  PollId,
  PollOptionId,
  type ParticipantPoll,
  type ParticipantSnapshot,
  type ResponseInput,
  type ResultsSnapshot
} from "@workshop/domain"
import { Option, Schema } from "effect"
import { ParticipantLayer, Respond } from "./Commands.ts"
import { respondFailureText } from "./InvalidInputText.ts"
import { LiveParticipant, LiveResults, type ParticipantView } from "./Queries.ts"
import { resultsView } from "./ResultsView.ts"
import { latestValue, matchLoadable, refreshFailure, staleText } from "./ui/Loadable.ts"

const Props = Schema.Struct({
  /** True when the page was opened with a wrong Join Code. */
  joinFailed: Schema.Boolean
})

const Model = Schema.Struct({
  /** The Word Cloud entry being typed, and the Poll it's for. Null shows the saved entry. */
  entryDraft: Schema.NullOr(Schema.Struct({ pollId: PollId, text: Schema.String })),
  /** The Poll whose answer form the Participant reopened to change their Response. */
  editing: Schema.NullOr(PollId),
  error: Schema.NullOr(Schema.String)
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  ChoseOption: { pollId: PollId, optionId: PollOptionId },
  ChangedEntry: { pollId: PollId, text: Schema.String },
  SubmittedEntry: { pollId: PollId, text: Schema.String },
  ClickedChangeAnswer: { pollId: PollId },
  SucceededRespond: { pollId: PollId },
  FailedRespond: { pollId: PollId, error: Schema.String }
})

/** The Participant's view of their state, or null before it loads. */
const joinedSnapshot = (view: ParticipantView | null): ParticipantSnapshot | null =>
  view?._tag === "Joined" ? view.snapshot : null

/** True when the Participant has answered the Active Poll and isn't changing their answer: the page shows results. */
const showsResults = (snapshot: ParticipantSnapshot | null, model: Model): snapshot is ParticipantSnapshot =>
  snapshot !== null &&
  snapshot.activePoll !== null &&
  snapshot.response?.pollId === snapshot.activePoll.id &&
  model.editing !== snapshot.activePoll.id

const INVALID_LINK = "This link isn't valid. Scan the QR code on the screen again."
const SIGNED_OUT = "The Join Code has changed. Scan the QR code on the screen again."

/**
 * The Participant View: the Active Poll's answer form, a waiting screen, or
 * the invalid-link message. Once the Participant answers, it shows the
 * Poll's live results (only the total while a Facilitator hides them), with
 * a button to go back and change the answer.
 *
 * An answer shows at once: `Respond` patches {@link LiveParticipant}
 * optimistically, and a refused answer drops back to the server's, with
 * the error, on the answer form. Follows the Active Poll live. When a
 * Facilitator changes the Join Code the stream ends, and the page asks the
 * Participant to scan the new QR code.
 */
export const ParticipantPage = Html.component({
  name: "ParticipantPage",
  props: Props,
  model: Model,
  message: Message,
  queries: {
    participant: { query: LiveParticipant, args: ({ props }) => (props.joinFailed ? undefined : {}) },
    results: {
      query: LiveResults,
      // Open while a Poll is active, not only once answered, so the results
      // are ready (and follow the answer optimistically) when the page shows them.
      args: ({ queries }) => {
        const poll = joinedSnapshot(Option.getOrNull(latestValue(queries.participant)))?.activePoll
        return poll ? { pollId: poll.id } : undefined
      }
    }
  }
})
  .make({
    init: (): Model => ({ editing: null, entryDraft: null, error: null }),
    update: ($, message) => {
      const respond = (pollId: PollId, response: ResponseInput) =>
        $.set({ ...$.model, editing: null, error: null }).run(
          Respond.make({ pollId, response }).pipe(
            Command.match({
              onSuccess: () => Message.SucceededRespond({ pollId }),
              onFailure: (error) => Message.FailedRespond({ pollId, error: respondFailureText(error) })
            })
          )
        )
      switch (message._tag) {
        case "ChoseOption":
          return respond(message.pollId, { optionId: message.optionId })
        case "ChangedEntry":
          return { ...$.model, entryDraft: { pollId: message.pollId, text: message.text }, error: null }
        case "SubmittedEntry":
          return respond(message.pollId, { text: message.text })
        case "ClickedChangeAnswer":
          return { ...$.model, editing: message.pollId, error: null }
        case "SucceededRespond":
          return $.model.entryDraft?.pollId === message.pollId ? { ...$.model, entryDraft: null } : $.model
        case "FailedRespond":
          // Back to the form, where the answer the server kept shows.
          return { ...$.model, editing: message.pollId, error: message.error }
      }
    },
    view: (h, model) => {
      const invalidLink = (notice: string) =>
        h.div.class("card").children(h.h2("Can't join"), h.p.class("notice").children(notice))

      const waiting = () =>
        h.div
          .class("card waiting")
          .children(h.h2("You're in"), h.p.class("notice").children("Waiting for the next Poll. Keep this page open."))

      const optionsForm = (poll: ParticipantPoll, snapshot: ParticipantSnapshot) => {
        const chosen = snapshot.response?.pollId === poll.id ? snapshot.response.optionId : null
        const chosenLabel = poll.options.find((option) => option.id === chosen)?.label ?? null
        return h.div.class("card").children(
          h.h2(poll.question),
          h.div.class("answer-options").children(
            ...poll.options.map((option) =>
              h.button
                .class(option.id === chosen ? "answer-option chosen" : "answer-option")
                .attr("type", "button")
                .attr("aria-pressed", option.id === chosen ? "true" : "false")
                .on("click", () => Message.ChoseOption({ pollId: poll.id, optionId: option.id }))
                .children(option.label)
            )
          ),
          chosenLabel === null
            ? h.p.class("notice").children("Tap an option to answer.")
            : h.p.class("notice").children(`Your answer: ${chosenLabel}. Tap another option to change it.`)
        )
      }

      const entryForm = (poll: ParticipantPoll, snapshot: ParticipantSnapshot) => {
        const saved = snapshot.response?.pollId === poll.id ? snapshot.response.text : null
        const text = model.entryDraft?.pollId === poll.id ? model.entryDraft.text : (saved ?? "")
        return h.div.class("card").children(
          h.h2(poll.question),
          h.form
            .class("entry-form")
            .on("submit", () => Message.SubmittedEntry({ pollId: poll.id, text }))
            .children(
              h.label.class("visually-hidden").attr("for", "entry").children("Your answer"),
              h.input
                .attr("id", "entry")
                .attr("type", "text")
                .attr("maxlength", String(MAX_ENTRY_LENGTH))
                .attr("autocomplete", "off")
                .attr("placeholder", "Type a short answer")
                .value(text)
                .on("input", ({ value }) => Message.ChangedEntry({ pollId: poll.id, text: value })),
              h.button
                .class("button")
                .attr("type", "submit")
                .children(saved === null ? "Send" : "Update")
            ),
          saved === null
            ? h.p.class("notice").children(`Up to ${MAX_ENTRY_LENGTH} characters.`)
            : h.p.class("notice").children(`Your answer: ${saved}.`)
        )
      }

      const responseForm = (poll: ParticipantPoll, snapshot: ParticipantSnapshot) =>
        poll.kind === "wordCloud" ? entryForm(poll, snapshot) : optionsForm(poll, snapshot)

      const answerLabel = (poll: ParticipantPoll, snapshot: ParticipantSnapshot) =>
        poll.kind === "wordCloud"
          ? snapshot.response?.text
          : poll.options.find((option) => option.id === snapshot.response?.optionId)?.label

      const resultsCard = (poll: ParticipantPoll, snapshot: ParticipantSnapshot) => {
        const renderResults = (results: ResultsSnapshot | null) =>
          results === null
            ? h.p.class("notice").children("This Poll's results aren't available.")
            : results.hidden
              ? h.div.children(
                  resultsView(h, results),
                  h.p.class("notice").children("Results show here once the Facilitator reveals them.")
                )
              : resultsView(h, results)
        const resultsRefreshFailed = Option.getOrNull(refreshFailure(h.queries.results))
        return h.div.class("card").children(
          h.h2(poll.question),
          h.p.class("notice").children(`Your answer: ${answerLabel(poll, snapshot) ?? ""}`),
          matchLoadable(h.queries.results, {
            onLoading: () => h.p.class("notice").children("Loading results..."),
            onFailure: (message) => h.p.class("notice").attr("role", "alert").children(message),
            onValue: (maybeResults) => renderResults(Option.getOrNull(maybeResults))
          }),
          resultsRefreshFailed !== null
            ? h.p.class("notice").attr("role", "status").children(staleText(resultsRefreshFailed))
            : null,
          h.div.class("actions").children(
            h.button
              .class("button secondary")
              .attr("type", "button")
              .on("click", () => Message.ClickedChangeAnswer({ pollId: poll.id }))
              .children("Change answer")
          )
        )
      }

      const view = Option.getOrNull(latestValue(h.queries.participant))
      const snapshot = joinedSnapshot(view)
      // Once this device isn't a Participant, a Response's error is moot.
      const joined = !h.props.joinFailed && snapshot !== null

      const refreshFailed = Option.getOrNull(refreshFailure(h.queries.participant))
      const body = h.props.joinFailed
        ? invalidLink(INVALID_LINK)
        : matchLoadable(h.queries.participant, {
            onLoading: () => h.div.class("card").children("Loading..."),
            onFailure: (message) => h.div.class("card").attr("role", "alert").children(message),
            onValue: (value) => {
              switch (value._tag) {
                case "SignedOut":
                  return invalidLink(SIGNED_OUT)
                case "NotJoined":
                  return invalidLink(INVALID_LINK)
                case "Joined": {
                  const poll = value.snapshot.activePoll
                  if (poll === null) return waiting()
                  return showsResults(value.snapshot, model)
                    ? resultsCard(poll, value.snapshot)
                    : responseForm(poll, value.snapshot)
                }
              }
            }
          })

      return h.div
        .class("container")
        .children(
          h.header.class("header").children(h.h1("Effect Days Workshop")),
          model.error !== null && joined ? h.div.class("error").children(model.error) : null,
          refreshFailed !== null && joined
            ? h.div.class("error").attr("role", "status").children(staleText(refreshFailed))
            : null,
          body
        )
    }
  })
  .pipe(Component.provide(ParticipantLayer))
