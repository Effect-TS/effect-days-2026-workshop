import { CardButton } from "#components/CardButton"
import { matchLoadable, refreshFailure, staleText } from "#components/Loadable"
import { ResultsView } from "#components/ResultsView"
import {
  Action,
  ActionFailure,
  actionFailureText,
  isRunning
} from "#domain/Action"
import { GetPresentations } from "#queries/GetPresentations"
import { LiveResults } from "#queries/LiveResults"
import { PollId, type ResultsSnapshot } from "@workshop/domain"
import { Effect, Layer, Option, Schema } from "effect"
import { Command, Component, UiSchema, type UiStruct } from "effect/ui"
import { Html } from "effect/ui/html"
import { ApiClient } from "../../../../api/services/ApiClient.ts"
import { LiveStream } from "../../../../live/services/LiveStream.ts"
import { PollControls } from "../../../../presentations/services/PollControls.ts"
import { AppRoute } from "../../../../routes.ts"

export const ResultsPageProps = Schema.Struct({ pollId: PollId })

export const ResultsPageModel = Schema.Struct({ action: Action })
export type ResultsPageModel = typeof ResultsPageModel.Type

export const ResultsPageMessage = UiSchema.TaggedEnum({
  ClickedActivate: {},
  ClickedClose: {},
  ClickedHide: { text: Schema.String },
  ClickedReveal: {},
  SucceededActivatePoll: {},
  FailedActivatePoll: { failure: ActionFailure },
  SucceededClosePoll: {},
  FailedClosePoll: { failure: ActionFailure },
  SucceededHideEntry: {},
  FailedHideEntry: { failure: ActionFailure },
  SucceededRevealResults: {},
  FailedRevealResults: { failure: ActionFailure }
})
export type ResultsPageMessage = typeof ResultsPageMessage.Type

export class ActivatePoll
  extends Command.Service<ActivatePoll>()("results/ActivatePoll", {
    args: { pollId: PollId },
    success: ResultsPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return ({ pollId }) =>
        polls.activate(pollId).pipe(
          Effect.match({
            onSuccess: () => ResultsPageMessage.SucceededActivatePoll(),
            onFailure: (failure) =>
              ResultsPageMessage.FailedActivatePoll({ failure })
          })
        )
    })
  )
}

export class ClosePoll
  extends Command.Service<ClosePoll>()("results/ClosePoll", {
    args: { pollId: PollId },
    success: ResultsPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return ({ pollId }) =>
        polls.close(pollId).pipe(
          Effect.match({
            onSuccess: () => ResultsPageMessage.SucceededClosePoll(),
            onFailure: (failure) =>
              ResultsPageMessage.FailedClosePoll({ failure })
          })
        )
    })
  )
}

/** Leaves a Word Cloud entry out of the results. The page updates over its live stream. */
export class HideEntry
  extends Command.Service<HideEntry>()("results/HideEntry", {
    args: { pollId: PollId, text: Schema.String },
    success: ResultsPageMessage
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return (options) =>
        polls.hideEntry(options).pipe(
          Effect.match({
            onSuccess: () => ResultsPageMessage.SucceededHideEntry(),
            onFailure: (failure) =>
              ResultsPageMessage.FailedHideEntry({ failure })
          })
        )
    })
  )
}

export class RevealResults
  extends Command.Service<RevealResults>()("results/RevealResults", {
    args: { pollId: PollId },
    success: ResultsPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return ({ pollId }) =>
        polls.revealResults(pollId).pipe(
          Effect.match({
            onSuccess: () => ResultsPageMessage.SucceededRevealResults(),
            onFailure: (failure) =>
              ResultsPageMessage.FailedRevealResults({ failure })
          })
        )
    })
  )
}

const ResultsPageDef = Html.component({
  name: "ResultsPage",
  props: ResultsPageProps,
  model: ResultsPageModel,
  message: ResultsPageMessage,
  queries: {
    results: {
      query: LiveResults,
      args: ({ props }) => ({ pollId: props.pollId })
    }
  }
})

const running = { action: Action.Running() } satisfies UiStruct.EvolveFields<
  ResultsPageModel
>

const settled = { action: Action.Idle() } satisfies UiStruct.EvolveFields<
  ResultsPageModel
>

const failed = (failure: ActionFailure) =>
  ({ action: Action.Failed({ failure }) }) satisfies UiStruct.EvolveFields<
    ResultsPageModel
  >

const resultsCard = ResultsPageDef.fragment((h, { busy, results }: {
  readonly results: ResultsSnapshot
  readonly busy: boolean
}) =>
  h.section.class("card").children(
    h.div
      .class("poll-heading")
      .children(
        h.h2(results.question),
        h.span.class(`status status-${results.status}`).children(results.status)
      ),
    ResultsView(h, results, {
      onHide: (text) => ResultsPageMessage.ClickedHide({ text })
    }),
    h.div.class("actions").children(
      results.hidden
        ? CardButton(h, {
          variant: "primary",
          disabled: busy,
          onPress: ResultsPageMessage.ClickedReveal()
        })
          .children("Reveal results")
        : null,
      results.status === "active"
        ? CardButton(h, {
          variant: "secondary",
          disabled: busy,
          onPress: ResultsPageMessage.ClickedClose()
        })
          .children("Close")
        : CardButton(h, {
          variant: "primary",
          disabled: busy,
          onPress: ResultsPageMessage.ClickedActivate()
        })
          .children("Activate")
    )
  )
)

/**
 * The Dashboard's results page for one Poll, updating live: counts per option
 * or the Word Cloud (where the Facilitator can hide an entry), and the total.
 * While results are hidden it shows only the total and a Reveal button.
 */
export const ResultsPageNoDeps = ResultsPageDef.make({
  init: () => ({ action: Action.Idle() }),
  update: {
    ClickedActivate: ($) =>
      $.evolve(running).run(ActivatePoll.make({ pollId: $.props.pollId })),

    ClickedClose: ($) =>
      $.evolve(running).run(ClosePoll.make({ pollId: $.props.pollId })),

    ClickedHide: ($, { text }) =>
      $.evolve(running).run(HideEntry.make({ pollId: $.props.pollId, text })),

    ClickedReveal: ($) =>
      $.evolve(running).run(RevealResults.make({ pollId: $.props.pollId })),

    SucceededActivatePoll: ($) => $.evolve(settled),

    FailedActivatePoll: ($, { failure }) => $.evolve(failed(failure)),

    SucceededClosePoll: ($) => $.evolve(settled),

    FailedClosePoll: ($, { failure }) => $.evolve(failed(failure)),

    SucceededHideEntry: ($) => $.evolve(settled),

    FailedHideEntry: ($, { failure }) => $.evolve(failed(failure)),

    SucceededRevealResults: ($) => $.evolve(settled),

    FailedRevealResults: ($, { failure }) => $.evolve(failed(failure))
  },
  view: (h, model) => {
    const busy = isRunning(model.action)

    const body = matchLoadable(h.queries.results, {
      onLoading: () => h.div.class("card").children("Loading..."),
      onFailure: (message) =>
        h.div.class("card").attr("role", "alert").children(message),
      onValue: Option.match({
        onNone: () => h.div.class("card").children("That Poll doesn't exist."),
        onSome: (results) => resultsCard(h, { results, busy })
      })
    })

    return h.div
      .class("container")
      .children(
        h.header
          .class("header")
          .children(
            h.h1("Results"),
            h.a.attr("href", AppRoute.Dashboard.href()).children(
              "Back to the Dashboard"
            )
          ),
        Action.is("Failed")(model.action)
          ? h.div.class("error").children(
            actionFailureText(model.action.failure)
          )
          : null,
        Option.match(refreshFailure(h.queries.results), {
          onNone: () => null,
          onSome: (message) =>
            h.div.class("error").attr("role", "status").children(
              staleText(message)
            )
        }),
        body
      )
  }
})

export const ResultsPage = ResultsPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      LiveResults.layer,
      Layer.mergeAll(
        ActivatePoll.layer,
        ClosePoll.layer,
        HideEntry.layer,
        RevealResults.layer
      ).pipe(
        Layer.provide(PollControls.layer)
      )
    ).pipe(Layer.provide(LiveStream.layer), Layer.provide(ApiClient.layer))
  )
)
