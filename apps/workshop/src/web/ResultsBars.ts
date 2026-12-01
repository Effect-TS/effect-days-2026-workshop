import type { Html } from "@effect/ui/html"
import type { ResultsSnapshot } from "@workshop/domain"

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
      h.p.class("results-total").children(`${results.total} ${results.total === 1 ? "Response" : "Responses"}`)
    )

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function percent(count: number, total: number): number {
  return total === 0 ? 0 : Math.round((count / total) * 100)
}
