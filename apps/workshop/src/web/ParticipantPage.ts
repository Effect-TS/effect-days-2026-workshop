import { Command, Component, UiSchema } from "@effect/ui"
import { Html } from "@effect/ui/html"
import { PollId, PollOptionId, type ParticipantPoll, type ParticipantSnapshot } from "@workshop/domain"
import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { ActionResult, Respond } from "./Commands.ts"
import { GetParticipantSnapshot } from "./Queries.ts"

const Props = Schema.Struct({
  /** True when the page was opened with a wrong Join Code. */
  joinFailed: Schema.Boolean
})

const Model = Schema.Struct({
  busy: Schema.Boolean,
  error: Schema.NullOr(Schema.String)
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  ChoseOption: { pollId: PollId, optionId: PollOptionId },
  CompletedRespond: { result: ActionResult }
})

const INVALID_LINK = "This link isn't valid. Scan the QR code on the screen again."

/**
 * The Participant View: the Active Poll's answer form with the Participant's
 * own Response, a waiting screen, or the invalid-link message. Never shows
 * results.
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
    init: (): Model => ({ busy: false, error: null }),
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
      }
    },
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
        onSuccess: ({ value: snapshot }) => {
          if (h.props.joinFailed || snapshot === null) {
            return invalidLink()
          }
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
  .pipe(Component.provide([GetParticipantSnapshot.layer, Respond.layer]))
