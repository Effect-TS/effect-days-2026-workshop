import { Command, Component, Subscription, UiSchema } from "@effect/ui"
import { Html } from "@effect/ui/html"
import { LivePaths, PollId, PollOptionId, type ParticipantPoll, ParticipantSnapshot } from "@workshop/domain"
import { Schema, Stream } from "effect"
import { AsyncResult } from "effect/reactivity"
import { ActionResult, Respond } from "./Commands.ts"
import * as LiveSocket from "./LiveSocket.ts"
import { GetParticipantSnapshot } from "./Queries.ts"

const Props = Schema.Struct({
  /** True when the page was opened with a wrong Join Code. */
  joinFailed: Schema.Boolean
})

const Model = Schema.Struct({
  busy: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  /** The newest snapshot pushed over the live socket. */
  live: Schema.NullOr(ParticipantSnapshot)
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  ChoseOption: { pollId: PollId, optionId: PollOptionId },
  CompletedRespond: { result: ActionResult },
  ReceivedSnapshot: { snapshot: ParticipantSnapshot }
})

const INVALID_LINK = "This link isn't valid. Scan the QR code on the screen again."

/**
 * The Participant View: the Active Poll's answer form with the Participant's
 * own Response, a waiting screen, or the invalid-link message. Never shows
 * results. Follows the Active Poll live over the Participant's socket.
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
    init: (): Model => ({ busy: false, error: null, live: null }),
    update: ($, message) => {
      switch (message._tag) {
        case "ChoseOption":
          return $.set({ ...$.model, busy: true, error: null }).run(
            Command.map(Respond.make({ pollId: message.pollId, optionId: message.optionId }), (result) =>
              Message.CompletedRespond({ result })
            )
          )
        case "CompletedRespond":
          return { ...$.model, busy: false, error: message.result.ok ? null : message.result.error }
        case "ReceivedSnapshot":
          return LiveSocket.isNewer(message.snapshot, $.model.live) ? { ...$.model, live: message.snapshot } : $.model
      }
    },
    subscriptions: ({ props, queries }) => [
      !props.joinFailed &&
        AsyncResult.isSuccess(queries.snapshot) &&
        queries.snapshot.value !== null &&
        Subscription.make(
          "live",
          LiveSocket.snapshots(LivePaths.participant, (message) =>
            message._tag === "ParticipantSnapshot" ? message.snapshot : undefined
          ).pipe(Stream.map((snapshot) => Message.ReceivedSnapshot({ snapshot })))
        )
    ],
    view: (h, model) => {
      const disabledAttr = model.busy ? "" : undefined

      const invalidLink = () =>
        h.div.class("card").children(h.h2("Can't join"), h.p.class("notice").children(INVALID_LINK))

      const waiting = () =>
        h.div
          .class("card waiting")
          .children(h.h2("You're in"), h.p.class("notice").children("Waiting for the next Poll. Keep this page open."))

      const answerForm = (poll: ParticipantPoll, snapshot: ParticipantSnapshot) => {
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

      const body = AsyncResult.match(h.queries.snapshot, {
        onInitial: () => h.div.class("card").children("Loading..."),
        onFailure: () => h.div.class("card").children("Can't reach the Workshop. Check your connection and reload."),
        onSuccess: ({ value }) => {
          if (h.props.joinFailed || value === null) {
            return invalidLink()
          }
          const snapshot = LiveSocket.newest(value, model.live)!
          return snapshot.activePoll === null ? waiting() : answerForm(snapshot.activePoll, snapshot)
        }
      })

      return h.div
        .class("container")
        .children(
          h.header.class("header").children(h.h1("Effect Days Workshop")),
          model.error !== null ? h.div.class("error").children(model.error) : null,
          body
        )
    }
  })
  .pipe(Component.provide([GetParticipantSnapshot.layer, Respond.layer, LiveSocket.layer]))
