import { percent } from "#domain/Presentations"
import type { ResultsSnapshot } from "@workshop/domain"
import { Array } from "effect"
import type { Html } from "effect/ui/html"

/** Hidden Results: no counts, just how many have answered so far. */
export const HiddenResults = <M>(h: Html.H<M>, results: ResultsSnapshot) =>
  h.div
    .class("results-hidden")
    .children(
      h.p.class("results-hidden-label").children("Results hidden"),
      total(h, results)
    )

/**
 * Multiple Choice results as horizontal bars, one per option with its count
 * and percentage, then the total number of Responses. Shared by the
 * Dashboard results page and the Presenter View, so
 * results look the same everywhere. Size it from the surrounding CSS.
 */
export const ResultsBars = <M>(h: Html.H<M>, results: ResultsSnapshot) =>
  h.div
    .class("results-bars")
    .children(
      h.ol
        .class("results")
        .children(
          Array.map(results.options, ({ label, count = 0 }) =>
            h.li
              .class("result")
              .children(
                h.div.class("result-label").children(label),
                h.div
                  .class("result-bar")
                  .children(
                    h.div.class("result-fill").attr(
                      "style",
                      `width: ${percent(count, results.total)}%`
                    )
                  ),
                h.div.class("result-count").children(
                  `${count} (${percent(count, results.total)}%)`
                )
              ))
        ),
      total(h, results)
    )

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function total<M>(h: Html.H<M>, results: ResultsSnapshot) {
  return h.p.class("results-total").children(
    `${results.total} ${results.total === 1 ? "Response" : "Responses"}`
  )
}
