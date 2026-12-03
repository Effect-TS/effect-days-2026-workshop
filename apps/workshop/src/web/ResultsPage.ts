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
  maybeError: Schema.Option(Schema.String),
  /** The newest results pushed over the live stream. */
  maybeLive: Schema.Option(ResultsSnapshot)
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

const complete = (result: ActionResult) => Message.CompletedAction({ result })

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
    init: (): Model => ({ busy: false, maybeError: Option.none(), maybeLive: Option.none() }),
    update: {
      ClickedActivate: ($) =>
        $.evolve({ busy: true, maybeError: Option.none() }).run(
          Command.map(ActivatePoll.make({ pollId: $.props.pollId }), complete)
        ),

      ClickedClose: ($) =>
        $.evolve({ busy: true, maybeError: Option.none() }).run(
          Command.map(ClosePoll.make({ pollId: $.props.pollId }), complete)
        ),

      ClickedHide: ($, { text }) =>
        $.evolve({ busy: true, maybeError: Option.none() }).run(
          Command.map(HideEntry.make({ pollId: $.props.pollId, text }), complete)
        ),

      ClickedReveal: ($) =>
        $.evolve({ busy: true, maybeError: Option.none() }).run(
          Command.map(RevealResults.make({ pollId: $.props.pollId }), complete)
        ),

      CompletedAction: ($, { result }) =>
        $.evolve({ busy: false, maybeError: result.ok ? Option.none() : Option.some(result.error) }),

      ReceivedResults: ($, { snapshot }) =>
        LiveStream.isNewer(snapshot, $.model.maybeLive) ? $.evolve({ maybeLive: Option.some(snapshot) }) : $.model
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

      const body = matchLoadable(h.queries.results, {
        onLoading: () => h.div.class("card").children("Loading..."),
        onFailure: (message) => h.div.class("card").attr("role", "alert").children(message),
        onValue: (maybeResults) =>
          Option.match(maybeResults, {
            onNone: () => h.div.class("card").children("That Poll doesn't exist."),
            onSome: (results) => renderResults(LiveStream.newerOf(results, model.maybeLive))
          })
      })

      return h.div.class("container").children(
        h.header
          .class("header")
          .children(h.h1("Results"), h.a.attr("href", DASHBOARD_PATH).children("Back to the Dashboard")),
        Option.match(model.maybeError, {
          onNone: () => null,
          onSome: (error) => h.div.class("error").children(error)
        }),
        Option.match(refreshFailure(h.queries.results), {
          onNone: () => null,
          onSome: (message) => h.div.class("error").attr("role", "status").children(staleText(message))
        }),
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
