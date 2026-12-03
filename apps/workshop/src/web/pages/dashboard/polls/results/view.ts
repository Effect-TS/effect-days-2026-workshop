import { ActivatePoll, ClosePoll, HideEntry, RevealResults } from "#commands"
import {
  cardButton,
  matchLoadable,
  refreshFailure,
  resultsView,
  staleText
} from "#components"
import { actionFailureText } from "#domain"
import { AppRoute } from "#routes"
import type { ResultsSnapshot } from "@workshop/domain"
import { Option } from "effect"
import { ResultsPageDef, ResultsPageMessage } from "./definition.ts"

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

export const view = ResultsPageDef.view((h, model) => {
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
