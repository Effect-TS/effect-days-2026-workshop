import { Command, Component, Subscription, UiSchema } from "@effect/ui"
import { Html } from "@effect/ui/html"
import { LivePaths, PollId, ResultsSnapshot } from "@workshop/domain"
import { Schema, Stream } from "effect"
import { AsyncResult } from "effect/reactivity"
import { ActionResult, ActivatePoll, ClosePoll } from "./Commands.ts"
import * as LiveSocket from "./LiveSocket.ts"
import { GetResults } from "./Queries.ts"

const Props = Schema.Struct({ pollId: PollId })

const Model = Schema.Struct({
  busy: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  /** The newest results pushed over the live socket. */
  live: Schema.NullOr(ResultsSnapshot)
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  ClickedActivate: {},
  ClickedClose: {},
  CompletedAction: { result: ActionResult },
  ReceivedResults: { snapshot: ResultsSnapshot }
})

/** The Dashboard's results page for one Poll: counts per option and the total, updating live. */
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
        case "CompletedAction":
          return { ...$.model, busy: false, error: message.result.ok ? null : message.result.error }
        case "ReceivedResults":
          return LiveSocket.isNewer(message.snapshot, $.model.live) ? { ...$.model, live: message.snapshot } : $.model
      }
    },
    subscriptions: ({ props }) => [
      Subscription.make("live", props.pollId, (pollId) =>
        LiveSocket.snapshots(LivePaths.poll(PollId.make(pollId)), (message) =>
          message._tag === "ResultsSnapshot" ? message.snapshot : undefined
        ).pipe(Stream.map((snapshot) => Message.ReceivedResults({ snapshot })))
      )
    ],
    view: (h, model) => {
      const disabledAttr = model.busy ? "" : undefined

      const renderResults = (results: ResultsSnapshot) =>
        h.section.class("card").children(
          h.div
            .class("poll-heading")
            .children(h.h2(results.question), h.span.class(`status status-${results.status}`).children(results.status)),
          h.ol
            .class("results")
            .children(
              ...results.options.map((option) =>
                h.li
                  .class("result")
                  .children(
                    h.div.class("result-label").children(option.label),
                    h.div
                      .class("result-bar")
                      .children(
                        h.div.class("result-fill").attr("style", `width: ${percent(option.count, results.total)}%`)
                      ),
                    h.div.class("result-count").children(`${option.count} (${percent(option.count, results.total)}%)`)
                  )
              )
            ),
          h.p.class("notice").children(`${results.total} ${results.total === 1 ? "Response" : "Responses"}`),
          h.div.class("actions").children(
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

      const body = AsyncResult.match(h.queries.results, {
        onInitial: () => h.div.class("card").children("Loading..."),
        onFailure: () => h.div.class("card").children("The API is unavailable."),
        onSuccess: ({ value }) =>
          value === null
            ? h.div.class("card").children("That Poll doesn't exist.")
            : renderResults(LiveSocket.newest(value, model.live)!)
      })

      return h.div
        .class("container")
        .children(
          h.header
            .class("header")
            .children(h.h1("Results"), h.a.attr("href", "/dashboard").children("Back to the Dashboard")),
          model.error !== null ? h.div.class("error").children(model.error) : null,
          body
        )
    }
  })
  .pipe(Component.provide([GetResults.layer, ActivatePoll.layer, ClosePoll.layer, LiveSocket.layer]))

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function percent(count: number, total: number): number {
  return total === 0 ? 0 : Math.round((count / total) * 100)
}
