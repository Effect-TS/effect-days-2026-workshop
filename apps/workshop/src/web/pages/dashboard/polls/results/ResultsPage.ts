import { ActivatePoll, ClosePoll, HideEntry, RevealResults } from "#commands"
import {
  cardButton,
  matchLoadable,
  refreshFailure,
  resultsView,
  staleText
} from "#components"
import { ActionFailure, actionFailureText } from "#domain"
import { LiveResults } from "#queries"
import { AppRoute } from "#routes"
import { ApiClient, LiveStream } from "#services"
import { PollId, type ResultsSnapshot } from "@workshop/domain"
import { Layer, Option, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

export const ResultsPageProps = Schema.Struct({ pollId: PollId })
export type ResultsPageProps = typeof ResultsPageProps.Type

export const ResultsPageModel = Schema.Struct({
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

export const ResultsPageDef = Html.component({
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

export type ResultsPageUpdate = Component.Update<
  ResultsPageModel,
  ResultsPageMessage,
  never,
  ResultsPageProps,
  { readonly results: Component.QueryOne<typeof LiveResults> }
>

const init = ResultsPageDef.init(() => ({
  maybeFailure: Option.none()
}))

export const reportFailure = Command.match({
  onSuccess: () => Component.noop,
  onFailure: (failure: ActionFailure) =>
    ResultsPageMessage.FailedPollAction({ failure })
})

const startedAction = ($: ResultsPageUpdate) =>
  $.evolve({ maybeFailure: Option.none() })

const update = ResultsPageDef.update({
  ClickedActivate: ($) =>
    startedAction($).run(
      ActivatePoll.make({ pollId: $.props.pollId }).pipe(reportFailure)
    ),

  ClickedClose: ($) =>
    startedAction($).run(
      ClosePoll.make({ pollId: $.props.pollId }).pipe(reportFailure)
    ),

  ClickedHide: ($, { text }) =>
    startedAction($).run(
      HideEntry.make({ pollId: $.props.pollId, text }).pipe(reportFailure)
    ),

  ClickedReveal: ($) =>
    startedAction($).run(
      RevealResults.make({ pollId: $.props.pollId }).pipe(reportFailure)
    ),

  FailedPollAction: ($, { failure }) =>
    $.evolve({ maybeFailure: Option.some(failure) })
})

const resultsCard = ResultsPageDef.fragment((h, { busy, results }: {
  readonly results: ResultsSnapshot
  readonly busy: boolean
}) =>
  h.section
    .class("card")
    .children(
      h.div
        .class("poll-heading")
        .children(
          h.h2(results.question),
          h.span
            .class(`status status-${results.status}`)
            .children(results.status)
        ),
      resultsView(h, results, {
        onHide: (text) => ResultsPageMessage.ClickedHide({ text })
      }),
      h.div
        .class("actions")
        .children(
          results.hidden &&
            cardButton(h, {
              variant: "primary",
              disabled: busy,
              onPress: ResultsPageMessage.ClickedReveal()
            })
              .children("Reveal results"),
          results.status === "active"
            ? cardButton(h, {
              variant: "secondary",
              disabled: busy,
              onPress: ResultsPageMessage.ClickedClose()
            })
              .children("Close")
            : cardButton(h, {
              variant: "primary",
              disabled: busy,
              onPress: ResultsPageMessage.ClickedActivate()
            })
              .children("Activate")
        )
    )
)

const view = ResultsPageDef.view((h, model) => {
  const busy = h.isRunning(ActivatePoll) || h.isRunning(ClosePoll) ||
    h.isRunning(HideEntry) || h.isRunning(RevealResults)
  const maybeRefreshFailure = refreshFailure(h.queries.results)

  const body = matchLoadable(h.queries.results, {
    onLoading: () =>
      h.div
        .class("card")
        .children("Loading..."),
    onFailure: (message) =>
      h.div
        .class("card")
        .attr("role", "alert")
        .children(message),
    onValue: Option.match({
      onNone: () =>
        h.div
          .class("card")
          .children("That Poll doesn't exist."),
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
          h.a
            .attr("href", AppRoute.Dashboard.href())
            .children("Back to the Dashboard")
        ),
      Option.isSome(model.maybeFailure) &&
        h.div
          .class("error")
          .children(actionFailureText(model.maybeFailure.value)),
      Option.isSome(maybeRefreshFailure) &&
        h.div
          .class("error")
          .attr("role", "status")
          .children(staleText(maybeRefreshFailure.value)),
      body
    )
})

export const ResultsPageNoDeps = ResultsPageDef.make({ init, update, view })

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
