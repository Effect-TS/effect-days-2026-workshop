import { matchLoadable, refreshFailure, staleText } from "#components/Loadable"
import { ResultsView } from "#components/ResultsView"
import { ActionResult } from "#domain/ActionResult"
import { GetPresentations } from "#queries/GetPresentations"
import { GetPresenter } from "#queries/GetPresenter"
import { GetResults } from "#queries/GetResults"
import { PollId, ResultsSnapshot } from "@workshop/domain"
import { Effect, Layer, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import * as LiveStream from "../../../../live/services/LiveStream.ts"
import { PollControls } from "../../../../presentations/services/PollControls.ts"
import { AppRoute } from "../../../../routes.ts"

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

class ActivatePoll extends Command.Service<ActivatePoll>()("results/ActivatePoll", {
  args: { pollId: PollId },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return ({ pollId }) => polls.activate(pollId)
    })
  )
}

class ClosePoll extends Command.Service<ClosePoll>()("results/ClosePoll", {
  args: { pollId: PollId },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return ({ pollId }) => polls.close(pollId)
    })
  )
}

/** Leaves a Word Cloud entry out of the results. The page updates over its live stream. */
class HideEntry extends Command.Service<HideEntry>()("results/HideEntry", {
  args: { pollId: PollId, text: Schema.String },
  success: ActionResult,
  invalidates: () => [GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return (options) => polls.hideEntry(options)
    })
  )
}

class RevealResults extends Command.Service<RevealResults>()("results/RevealResults", {
  args: { pollId: PollId },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return ({ pollId }) => polls.revealResults(pollId)
    })
  )
}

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
          return LiveStream.isNewer(message.snapshot, $.model.live) ? { ...$.model, live: message.snapshot } : $.model
      }
    },
    subscriptions: ({ props }) => [
      Subscription.make("live", props.pollId, (pollId) =>
        LiveStream.pollSnapshots(PollId.make(pollId)).pipe(
          Stream.map((snapshot) => Message.ReceivedResults({ snapshot }))
        ))
    ],
    view: (h, model) => {
      const disabledAttr = model.busy ? "" : undefined

      const renderResults = (results: ResultsSnapshot) =>
        h.section.class("card").children(
          h.div
            .class("poll-heading")
            .children(h.h2(results.question), h.span.class(`status status-${results.status}`).children(results.status)),
          ResultsView(h, results, { onHide: (text) => Message.ClickedHide({ text }) }),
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

      const refreshFailed = refreshFailure(h.queries.results)
      const body = matchLoadable(h.queries.results, {
        onLoading: () => h.div.class("card").children("Loading..."),
        onFailure: (message) => h.div.class("card").attr("role", "alert").children(message),
        onValue: (value) =>
          value === null
            ? h.div.class("card").children("That Poll doesn't exist.")
            : renderResults(LiveStream.newest(value, model.live)!)
      })

      return h.div
        .class("container")
        .children(
          h.header
            .class("header")
            .children(h.h1("Results"), h.a.attr("href", AppRoute.Dashboard.href()).children("Back to the Dashboard")),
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
      Layer.mergeAll(ActivatePoll.layer, ClosePoll.layer, HideEntry.layer, RevealResults.layer).pipe(
        Layer.provide(PollControls.layer)
      ),
      LiveStream.LiveStreamLayer
    ])
  )
