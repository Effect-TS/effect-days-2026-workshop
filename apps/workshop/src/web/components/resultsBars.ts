import { percent } from "#domain"
import type { ResultsSnapshot } from "@workshop/domain"
import { Array } from "effect"
import type { Html } from "effect/ui/html"

export const hiddenResults = <M>(h: Html.H<M>, results: ResultsSnapshot) =>
  h.div
    .class("results-hidden")
    .children(
      h.p
        .class("results-hidden-label")
        .children("Results hidden"),
      total(h, results)
    )

export const resultsBars = <M>(h: Html.H<M>, results: ResultsSnapshot) =>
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
                h.div
                  .class("result-label")
                  .children(label),
                h.div
                  .class("result-bar")
                  .children(
                    h.div
                      .class("result-fill")
                      .attr("style", `width: ${percent(count, results.total)}%`)
                  ),
                h.div
                  .class("result-count")
                  .children(`${count} (${percent(count, results.total)}%)`)
              ))
        ),
      total(h, results)
    )

function total<M>(h: Html.H<M>, results: ResultsSnapshot) {
  return h.p
    .class("results-total")
    .children(
      `${results.total} ${results.total === 1 ? "Response" : "Responses"}`
    )
}
