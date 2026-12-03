import type { Html } from "effect/ui/html"
import type { ResultsSnapshot } from "@workshop/domain"

/** Hidden Results: no counts, just how many have answered so far. */
export const hiddenResults = <M>(h: Html.H<M>, results: ResultsSnapshot) =>
  h.div
    .class("results-hidden")
    .children(h.p.class("results-hidden-label").children("Results hidden"), total(h, results))

/**
 * Multiple Choice results as horizontal bars, one per option with its count
 * and percentage, then the total number of Responses. Shared by the
 * Dashboard results page, the Presenter View and the Embed, so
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

/**
 * Multiple Choice results as filled rows, for the Embed on a slide: each
 * option is a lettered card that fills from the left by its share, with the
 * percentage large and the count small. The most-chosen options (every one,
 * when tied) are marked as leading. Rows shrink to fit the iframe.
 */
export const resultsRows = <M>(h: Html.H<M>, results: ResultsSnapshot) => {
  const top = Math.max(0, ...results.options.map(({ count = 0 }) => count))
  return h.div.class("results-rows").children(
    h.ol.class("rows").children(
      ...results.options.map(({ label, count = 0 }, index) => {
        const share = percent(count, results.total)
        return h.li
          .class("row", top > 0 && count === top && "leading")
          .children(
            h.div.class("row-fill").attr("style", `width: ${share}%`),
            h.span.class("row-key").children(String.fromCharCode(65 + index)),
            h.span.class("row-label").children(label),
            h.span.class("row-percent").children(`${share}%`),
            h.span.class("row-count").children(String(count))
          )
      })
    ),
    total(h, results)
  )
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function total<M>(h: Html.H<M>, results: ResultsSnapshot) {
  return h.p.class("results-total").children(`${results.total} ${results.total === 1 ? "Response" : "Responses"}`)
}

function percent(count: number, total: number): number {
  return total === 0 ? 0 : Math.round((count / total) * 100)
}
