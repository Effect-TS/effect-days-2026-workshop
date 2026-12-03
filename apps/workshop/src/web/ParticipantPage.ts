import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { MAX_ENTRY_LENGTH, PollId, PollOptionId, type ParticipantPoll, ParticipantSnapshot } from "@workshop/domain"
import { Schema, Stream } from "effect"
import { ActionResult, Respond } from "./Commands.ts"
import * as LiveStream from "./LiveStream.ts"
import { GetParticipantSnapshot } from "./Queries.ts"
import { latestValue, matchLoadable, refreshFailure, staleText } from "./ui/Loadable.ts"

const Props = Schema.Struct({
  /** True when the page was opened with a wrong Join Code. */
  joinFailed: Schema.Boolean
})

const Model = Schema.Struct({
  busy: Schema.Boolean,
  /** The Word Cloud entry being typed, and the Poll it's for. Null shows the saved entry. */
  entryDraft: Schema.NullOr(Schema.Struct({ pollId: PollId, text: Schema.String })),
  error: Schema.NullOr(Schema.String),
  /** The newest snapshot pushed over the live stream. */
  live: Schema.NullOr(ParticipantSnapshot),
  /** The server stopped taking this Participant: the Join Code changed (or the cookie expired). */
  signedOut: Schema.Boolean
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  ChoseOption: { pollId: PollId, optionId: PollOptionId },
  ChangedEntry: { pollId: PollId, text: Schema.String },
  SubmittedEntry: { pollId: PollId, text: Schema.String },
  CompletedRespond: { result: ActionResult },
  ReceivedSnapshot: { snapshot: ParticipantSnapshot },
  SignedOut: {}
})

const INVALID_LINK = "This link isn't valid. Scan the QR code on the screen again."
const SIGNED_OUT = "The Join Code has changed. Scan the QR code on the screen again."

/**
 * The Participant View: the Active Poll's answer form with the Participant's
 * own Response, a waiting screen, or the invalid-link message. Never shows
 * results. Follows the Active Poll live over the Participant's live stream.
 * When a Facilitator changes the Join Code the stream ends, and the page asks
 * the Participant to scan the new QR code.
 */
export const ParticipantPage = Html.component({
  name: "ParticipantPage",
  props: Props,
  model: Model,
  message: Message,
  queries: {
    snapshot: { query: GetParticipantSnapshot, args: () => ({}) }
  }
})
  .make({
    init: (): Model => ({ busy: false, entryDraft: null, error: null, live: null, signedOut: false }),
    update: ($, message) => {
      switch (message._tag) {
        case "ChoseOption":
          return $.set({ ...$.model, busy: true, error: null }).run(
            Command.map(Respond.make({ pollId: message.pollId, response: { optionId: message.optionId } }), (result) =>
              Message.CompletedRespond({ result })
            )
          )
        case "ChangedEntry":
          return { ...$.model, entryDraft: { pollId: message.pollId, text: message.text }, error: null }
        case "SubmittedEntry":
          return $.set({ ...$.model, busy: true, error: null }).run(
            Command.map(Respond.make({ pollId: message.pollId, response: { text: message.text } }), (result) =>
              Message.CompletedRespond({ result })
            )
          )
        case "CompletedRespond":
          return message.result.ok
            ? { ...$.model, busy: false, entryDraft: null, error: null }
            : { ...$.model, busy: false, error: message.result.error }
        case "ReceivedSnapshot":
          return LiveStream.isNewer(message.snapshot, $.model.live) ? { ...$.model, live: message.snapshot } : $.model
        case "SignedOut":
          return { ...$.model, busy: false, entryDraft: null, error: null, signedOut: true }
      }
    },
    subscriptions: ({ props, model, queries }) => [
      !props.joinFailed &&
        !model.signedOut &&
        latestValue(queries.snapshot) !== null &&
        Subscription.make(
          "live",
          LiveStream.participantSnapshots.pipe(
            Stream.map((snapshot) => Message.ReceivedSnapshot({ snapshot })),
            // The stream only ends when the server refuses this Participant.
            Stream.concat(Stream.succeed(Message.SignedOut()))
          )
        )
    ],
    view: (h, model) => {
      const disabledAttr = model.busy ? "" : undefined

      const invalidLink = (notice: string) =>
        h.div.class("card").children(h.h2("Can't join"), h.p.class("notice").children(notice))

      const waiting = () =>
        h.div
          .class("card waiting")
          .children(h.h2("You're in"), h.p.class("notice").children("Waiting for the next Poll. Keep this page open."))

      const optionsForm = (poll: ParticipantPoll, snapshot: ParticipantSnapshot) => {
        const chosen = snapshot.response?.optionId ?? null
        const chosenLabel = poll.options.find((option) => option.id === chosen)?.label ?? null
        return h.div.class("card").children(
          h.h2(poll.question),
          h.div.class("answer-options").children(
            ...poll.options.map((option) =>
              h.button
                .class(option.id === chosen ? "answer-option chosen" : "answer-option")
                .attr("type", "button")
                .attr("disabled", disabledAttr)
                .attr("aria-pressed", option.id === chosen ? "true" : "false")
                .on("click", () => Message.ChoseOption({ pollId: poll.id, optionId: option.id }))
                .children(option.label)
            )
          ),
          chosenLabel === null
            ? h.p.class("notice").children("Tap an option to answer.")
            : h.p.class("notice").children(`Your answer: ${chosenLabel}. You can change it while the Poll is open.`)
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
                .attr("disabled", disabledAttr)
                .children(saved === null ? "Send" : "Update")
            ),
          saved === null
            ? h.p.class("notice").children(`Up to ${MAX_ENTRY_LENGTH} characters.`)
            : h.p.class("notice").children(`Your answer: ${saved}. You can change it while the Poll is open.`)
        )
      }

      const responseForm = (poll: ParticipantPoll, snapshot: ParticipantSnapshot) =>
        poll.kind === "wordCloud" ? entryForm(poll, snapshot) : optionsForm(poll, snapshot)

      // A refused Response refetches the snapshot; once that says this device isn't a Participant, its error is moot.
      const joined = !model.signedOut && !h.props.joinFailed && latestValue(h.queries.snapshot) !== null

      const refreshFailed = refreshFailure(h.queries.snapshot)
      const body = matchLoadable(h.queries.snapshot, {
        onLoading: () => h.div.class("card").children("Loading..."),
        onFailure: (message) => h.div.class("card").attr("role", "alert").children(message),
        onValue: (value) => {
          if (model.signedOut) {
            return invalidLink(SIGNED_OUT)
          }
          if (h.props.joinFailed || value === null) {
            return invalidLink(INVALID_LINK)
          }
          const snapshot = LiveStream.newest(value, model.live)!
          return snapshot.activePoll === null ? waiting() : responseForm(snapshot.activePoll, snapshot)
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
  .pipe(Component.provide([GetParticipantSnapshot.layer, Respond.layer, LiveStream.LiveStreamLayer]))
