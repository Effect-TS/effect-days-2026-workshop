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
  maybeLive: Schema.Option(ResultsSnapshot),
  /** The last Embed control failure, shown small so the Facilitator notices a bad key. */
  maybeControlError: Schema.Option(Schema.String)
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  ReceivedResults: { snapshot: ResultsSnapshot },
  HandledControl: { maybeError: Schema.Option(Schema.String) }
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
    init: (): Model => ({ maybeLive: Option.none(), maybeControlError: Option.none() }),
    update: {
      ReceivedResults: ($, { snapshot }) =>
        LiveStream.isNewer(snapshot, $.model.maybeLive) ? $.evolve({ maybeLive: Option.some(snapshot) }) : $.model,

      HandledControl: ($, { maybeError }) => $.evolve({ maybeControlError: maybeError })
    },
    subscriptions: ({ props }) => [
      Subscription.make("live", props.pollId, (pollId) =>
        LiveStream.pollSnapshots(PollId.make(pollId)).pipe(
          Stream.map((snapshot) => Message.ReceivedResults({ snapshot }))
        )
      ),
      Subscription.make("control", props.pollId, (pollId) =>
        EmbedControl.fromParent(PollId.make(pollId)).pipe(
          Stream.map((result) =>
            Message.HandledControl({ maybeError: result.ok ? Option.none() : Option.fromNullishOr(result.error) })
          )
        )
      )
    ],
    view: (h, model) => {
      const renderResults = (results: ResultsSnapshot) =>
        h.section
          .class("embed-results")
          .children(h.h2.class("embed-question").children(results.question), resultsView(h, results))

      const body = matchLoadable(h.queries.results, {
        onLoading: () => h.p.class("notice").children("Loading..."),
        onFailure: (message) => h.p.class("notice").attr("role", "alert").children(message),
        onValue: (maybeResults) =>
          Option.match(maybeResults, {
            onNone: () => h.p.class("notice").children("That Poll doesn't exist."),
            onSome: (results) => renderResults(LiveStream.newerOf(results, model.maybeLive))
          })
      })

      return h.div.class("embed").children(
        body,
        Option.match(refreshFailure(h.queries.results), {
          onNone: () => null,
          onSome: (message) => h.p.class("embed-error").attr("role", "status").children(staleText(message))
        }),
        Option.match(model.maybeControlError, {
          onNone: () => null,
          onSome: (error) => h.p.class("embed-error").children(error)
        })
      )
    }
  })
  .pipe(Component.provide([GetResults.layer, LiveStream.LiveStreamLayer]))
