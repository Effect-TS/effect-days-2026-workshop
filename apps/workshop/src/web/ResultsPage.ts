import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { DASHBOARD_PATH, PollId, ResultsSnapshot } from "@workshop/domain"
import { Option, Schema, Stream } from "effect"
import { ActionResult, ActivatePoll, ClosePoll, HideEntry, RevealResults } from "./Commands.ts"
import * as LiveStream from "./LiveStream.ts"
import { GetResults } from "./Queries.ts"
import { resultsView } from "./ResultsView.ts"
import { matchLoadable, refreshFailure, staleText } from "./ui/Loadable.ts"

const Props = Schema.Struct({ pollId: PollId })

const Model = Schema.Struct({
  busy: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  /** The newest results pushed over the live stream. */
  live: Schema.NullOr(ResultsSnapshot)
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  ClickedActivate: {},
  ClickedClose: {},
  ClickedHide: { text: Schema.String },
  ClickedReveal: {},
  CompletedAction: { result: ActionResult },
  ReceivedResults: { snapshot: ResultsSnapshot }
})

/**
 * The Dashboard's results page for one Poll, updating live: counts per option
 * or the Word Cloud (where the Facilitator can hide an entry), and the total.
 * While results are hidden it shows only the total and a Reveal button.
 */
export const ResultsPage = Html.component({
  name: "ResultsPage",
  props: Props,
  model: Model,
  message: Message,
  queries: {
    results: { query: GetResults, args: ($) => ({ pollId: $.props.pollId }) }
  }
})
  .make({
    init: (): Model => ({ busy: false, error: null, live: null }),
    update: ($, message) => {
      const complete = (result: ActionResult) => Message.CompletedAction({ result })
      switch (message._tag) {
        case "ClickedActivate":
          return $.set({ ...$.model, busy: true, error: null }).run(
            Command.map(ActivatePoll.make({ pollId: $.props.pollId }), complete)
          )
        case "ClickedClose":
          return $.set({ ...$.model, busy: true, error: null }).run(
            Command.map(ClosePoll.make({ pollId: $.props.pollId }), complete)
          )
        case "ClickedHide":
          return $.set({ ...$.model, busy: true, error: null }).run(
            Command.map(HideEntry.make({ pollId: $.props.pollId, text: message.text }), complete)
          )
        case "ClickedReveal":
          return $.set({ ...$.model, busy: true, error: null }).run(
            Command.map(RevealResults.make({ pollId: $.props.pollId }), complete)
          )
        case "CompletedAction":
          return { ...$.model, busy: false, error: message.result.ok ? null : message.result.error }
        case "ReceivedResults":
          return LiveStream.isNewer(message.snapshot, Option.fromNullishOr($.model.live))
            ? { ...$.model, live: message.snapshot }
            : $.model
      }
    },
    subscriptions: ({ props }) => [
      Subscription.make("live", props.pollId, (pollId) =>
        LiveStream.pollSnapshots(PollId.make(pollId)).pipe(
          Stream.map((snapshot) => Message.ReceivedResults({ snapshot }))
        )
      )
    ],
    view: (h, model) => {
      const disabledAttr = model.busy ? "" : undefined

      const renderResults = (results: ResultsSnapshot) =>
        h.section.class("card").children(
          h.div
            .class("poll-heading")
            .children(h.h2(results.question), h.span.class(`status status-${results.status}`).children(results.status)),
          resultsView(h, results, { onHide: (text) => Message.ClickedHide({ text }) }),
          h.div.class("actions").children(
            results.hidden
              ? h.button
                  .class("button")
                  .attr("type", "button")
                  .attr("disabled", disabledAttr)
                  .on("click", () => Message.ClickedReveal())
                  .children("Reveal results")
              : null,
            results.status === "active"
              ? h.button
                  .class("button secondary")
                  .attr("type", "button")
                  .attr("disabled", disabledAttr)
                  .on("click", () => Message.ClickedClose())
                  .children("Close")
              : h.button
                  .class("button")
                  .attr("type", "button")
                  .attr("disabled", disabledAttr)
                  .on("click", () => Message.ClickedActivate())
                  .children("Activate")
          )
        )

      const refreshFailed = Option.getOrNull(refreshFailure(h.queries.results))
      const body = matchLoadable(h.queries.results, {
        onLoading: () => h.div.class("card").children("Loading..."),
        onFailure: (message) => h.div.class("card").attr("role", "alert").children(message),
        onValue: (maybeResults) =>
          Option.match(maybeResults, {
            onNone: () => h.div.class("card").children("That Poll doesn't exist."),
            onSome: (results) => renderResults(LiveStream.newerOf(results, Option.fromNullishOr(model.live)))
          })
      })

      return h.div
        .class("container")
        .children(
          h.header
            .class("header")
            .children(h.h1("Results"), h.a.attr("href", DASHBOARD_PATH).children("Back to the Dashboard")),
          model.error !== null ? h.div.class("error").children(model.error) : null,
          refreshFailed !== null
            ? h.div.class("error").attr("role", "status").children(staleText(refreshFailed))
            : null,
          body
        )
    }
  })
  .pipe(
    Component.provide([
      GetResults.layer,
      ActivatePoll.layer,
      ClosePoll.layer,
      HideEntry.layer,
      RevealResults.layer,
      LiveStream.LiveStreamLayer
    ])
  )
