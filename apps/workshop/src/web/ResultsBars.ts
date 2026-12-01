import type { Html } from "@effect/ui/html"
import type { ResultsSnapshot } from "@workshop/domain"

/**
 * A Poll's results as every results view shows them: only the total while
 * they are hidden (Hidden Results not yet revealed), otherwise the bars.
 */
export const resultsView = <M>(h: Html.H<M>, results: ResultsSnapshot) =>
  results.hidden ? hiddenResults(h, results) : resultsBars(h, results)

/** Hidden Results: no counts, just how many have answered so far. */
export const hiddenResults = <M>(h: Html.H<M>, results: ResultsSnapshot) =>
  h.div
    .class("results-hidden")
    .children(h.p.class("results-hidden-label").children("Results hidden"), total(h, results))

/**
 * Multiple Choice results as horizontal bars, one per option with its count
 * and percentage, then the total number of Responses. Shared by the
 * Dashboard results page and the Presenter View (and later the Embed), so
 * results look the same everywhere. Size it from the surrounding CSS.
 */
export const resultsBars = <M>(h: Html.H<M>, results: ResultsSnapshot) =>
  h.div
    .class("results-bars")
    .children(
      h.ol
        .class("results")
        .children(
          ...results.options.map(({ label, count = 0 }) =>
            h.li
              .class("result")
              .children(
                h.div.class("result-label").children(label),
                h.div
                  .class("result-bar")
                  .children(h.div.class("result-fill").attr("style", `width: ${percent(count, results.total)}%`)),
                h.div.class("result-count").children(`${count} (${percent(count, results.total)}%)`)
              )
          )
        ),
      total(h, results)
    )

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function total<M>(h: Html.H<M>, results: ResultsSnapshot) {
  return h.p.class("results-total").children(`${results.total} ${results.total === 1 ? "Response" : "Responses"}`)
}

function percent(count: number, total: number): number {
  return total === 0 ? 0 : Math.round((count / total) * 100)
}
