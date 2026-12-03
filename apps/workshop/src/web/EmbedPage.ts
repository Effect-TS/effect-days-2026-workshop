import { Component, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { PollId, ResultsSnapshot } from "@workshop/domain"
import { Option, Schema, Stream } from "effect"
import * as EmbedControl from "./EmbedControl.ts"
import * as LiveStream from "./LiveStream.ts"
import { resultsView } from "./ResultsView.ts"
import { GetResults } from "./Queries.ts"
import { matchLoadable, refreshFailure, staleText } from "./ui/Loadable.ts"

const Props = Schema.Struct({ pollId: PollId })

const Model = Schema.Struct({
  /** The newest results pushed over the live stream. */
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
          return LiveStream.isNewer(message.snapshot, Option.fromNullishOr($.model.live))
            ? { ...$.model, live: message.snapshot }
            : $.model
        case "HandledControl":
          return { ...$.model, controlError: message.error }
      }
    },
    subscriptions: ({ props }) => [
      Subscription.make("live", props.pollId, (pollId) =>
        LiveStream.pollSnapshots(PollId.make(pollId)).pipe(
          Stream.map((snapshot) => Message.ReceivedResults({ snapshot }))
        )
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
          .children(h.h2.class("embed-question").children(results.question), resultsView(h, results))

      const refreshFailed = Option.getOrNull(refreshFailure(h.queries.results))
      const body = matchLoadable(h.queries.results, {
        onLoading: () => h.p.class("notice").children("Loading..."),
        onFailure: (message) => h.p.class("notice").attr("role", "alert").children(message),
        onValue: (maybeResults) =>
          Option.match(maybeResults, {
            onNone: () => h.p.class("notice").children("That Poll doesn't exist."),
            onSome: (results) => renderResults(LiveStream.newerOf(results, Option.fromNullishOr(model.live)))
          })
      })

      return h.div
        .class("embed")
        .children(
          body,
          refreshFailed !== null
            ? h.p.class("embed-error").attr("role", "status").children(staleText(refreshFailed))
            : null,
          model.controlError !== null ? h.p.class("embed-error").children(model.controlError) : null
        )
    }
  })
  .pipe(Component.provide([GetResults.layer, LiveStream.LiveStreamLayer]))
