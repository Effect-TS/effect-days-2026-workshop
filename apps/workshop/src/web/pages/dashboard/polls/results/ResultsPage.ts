import { CardButton } from "#components/CardButton"
import { matchLoadable, refreshFailure, staleText } from "#components/Loadable"
import { ResultsView } from "#components/ResultsView"
import { ActionFailure, actionFailureText } from "#domain/Action"
import { LiveResults } from "#queries/LiveResults"
import { PollId, type ResultsSnapshot } from "@workshop/domain"
import { Layer, Option, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ApiClient } from "../../../../api/services/ApiClient.ts"
import { LiveStream } from "../../../../live/services/LiveStream.ts"
import {
  ActivatePoll,
  ClosePoll,
  HideEntry,
  RevealResults
} from "../../../../presentations/PollActions.ts"
import { AppRoute } from "../../../../routes.ts"

export const ResultsPageProps = Schema.Struct({ pollId: PollId })

export const ResultsPageModel = Schema.Struct({
  /** Why the last Poll action failed, shown until the next one starts. */
  maybeFailure: Schema.Option(ActionFailure)
})
export type ResultsPageModel = typeof ResultsPageModel.Type

export const ResultsPageMessage = UiSchema.TaggedEnum({
  ClickedActivate: {},
  ClickedClose: {},
  ClickedHide: { text: Schema.String },
  ClickedReveal: {},
  FailedPollAction: { failure: ActionFailure }
})
export type ResultsPageMessage = typeof ResultsPageMessage.Type

/** A Poll action reports nothing when it succeeds, and why it failed when it doesn't. */
const reportingFailure = Command.match({
  onSuccess: () => Component.noop,
  onFailure: (failure: ActionFailure) =>
    ResultsPageMessage.FailedPollAction({ failure })
})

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
      results.hidden &&
        CardButton(h, {
          variant: "primary",
          disabled: busy,
          onPress: ResultsPageMessage.ClickedReveal()
        })
          .children("Reveal results"),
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
  init: () => ({ maybeFailure: Option.none() }),
  update: {
    ClickedActivate: ($) =>
      $.evolve({ maybeFailure: Option.none() }).run(
        ActivatePoll.make({ pollId: $.props.pollId }).pipe(reportingFailure)
      ),

    ClickedClose: ($) =>
      $.evolve({ maybeFailure: Option.none() }).run(
        ClosePoll.make({ pollId: $.props.pollId }).pipe(reportingFailure)
      ),

    ClickedHide: ($, { text }) =>
      $.evolve({ maybeFailure: Option.none() }).run(
        HideEntry.make({ pollId: $.props.pollId, text }).pipe(reportingFailure)
      ),

    ClickedReveal: ($) =>
      $.evolve({ maybeFailure: Option.none() }).run(
        RevealResults.make({ pollId: $.props.pollId }).pipe(reportingFailure)
      ),

    FailedPollAction: ($, { failure }) =>
      $.evolve({ maybeFailure: Option.some(failure) })
  },
  view: (h, model) => {
    const busy = h.isRunning(ActivatePoll) || h.isRunning(ClosePoll) ||
      h.isRunning(HideEntry) || h.isRunning(RevealResults)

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
        Option.isSome(model.maybeFailure) &&
          h.div.class("error").children(
            actionFailureText(model.maybeFailure.value)
          ),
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
      ActivatePoll.layer,
      ClosePoll.layer,
      HideEntry.layer,
      RevealResults.layer
    ).pipe(Layer.provide(LiveStream.layer), Layer.provide(ApiClient.layer))
  )
)
