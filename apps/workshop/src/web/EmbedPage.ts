import { Component, Subscription, UiSchema } from "@effect/ui"
import { Html } from "@effect/ui/html"
import { LivePaths, PollId, ResultsSnapshot } from "@workshop/domain"
import { Schema, Stream } from "effect"
import { AsyncResult } from "effect/reactivity"
import * as EmbedControl from "./EmbedControl.ts"
import * as LiveSocket from "./LiveSocket.ts"
import { GetResults } from "./Queries.ts"

const Props = Schema.Struct({ pollId: PollId })

const Model = Schema.Struct({
  /** The newest results pushed over the live socket. */
  live: Schema.NullOr(ResultsSnapshot),
  /** The last Embed control failure, shown small so the Facilitator notices a bad key. */
  controlError: Schema.NullOr(Schema.String)
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  ReceivedResults: { snapshot: ResultsSnapshot },
  HandledControl: { error: Schema.NullOr(Schema.String) }
})

/**
 * The Embed: one Poll's live results, read-only, made to sit in an iframe
 * (a Slidev slide). It needs no sign-in. Its parent window can post
 * activate and close messages carrying an Embed Key (`EmbedControl.ts`).
 */
export const EmbedPage = Html.component({
  name: "EmbedPage",
  props: Props,
  model: Model,
  message: Message,
  queries: {
    results: { query: GetResults, args: ($) => ({ pollId: $.props.pollId }) }
  }
})
  .make({
    init: (): Model => ({ live: null, controlError: null }),
    update: ($, message) => {
      switch (message._tag) {
        case "ReceivedResults":
          return LiveSocket.isNewer(message.snapshot, $.model.live) ? { ...$.model, live: message.snapshot } : $.model
        case "HandledControl":
          return { ...$.model, controlError: message.error }
      }
    },
    subscriptions: ({ props }) => [
      Subscription.make("live", props.pollId, (pollId) =>
        LiveSocket.snapshots(LivePaths.poll(PollId.make(pollId)), (message) =>
          message._tag === "ResultsSnapshot" ? message.snapshot : undefined
        ).pipe(Stream.map((snapshot) => Message.ReceivedResults({ snapshot })))
      ),
      Subscription.make("control", props.pollId, (pollId) =>
        EmbedControl.fromParent(PollId.make(pollId)).pipe(
          Stream.map((result) => Message.HandledControl({ error: result.ok ? null : (result.error ?? null) }))
        )
      )
    ],
    view: (h, model) => {
      const renderResults = (results: ResultsSnapshot) =>
        h.section
          .class("embed-results")
          .children(
            h.h2.class("embed-question").children(results.question),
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
            h.p.class("notice").children(`${results.total} ${results.total === 1 ? "Response" : "Responses"}`)
          )

      const body = AsyncResult.match(h.queries.results, {
        onInitial: () => h.p.class("notice").children("Loading..."),
        onFailure: () => h.p.class("notice").children("The results are unavailable."),
        onSuccess: ({ value }) =>
          value === null
            ? h.p.class("notice").children("That Poll doesn't exist.")
            : renderResults(LiveSocket.newest(value, model.live)!)
      })

      return h.div
        .class("embed")
        .children(body, model.controlError !== null ? h.p.class("embed-error").children(model.controlError) : null)
    }
  })
  .pipe(Component.provide([GetResults.layer, LiveSocket.layer]))

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function percent(count: number, total: number): number {
  return total === 0 ? 0 : Math.round((count / total) * 100)
}
