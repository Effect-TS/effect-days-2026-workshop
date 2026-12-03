import type { Html } from "effect/ui/html"
import type { ResultsSnapshot } from "@workshop/domain"
import { hiddenResults, resultsBars, resultsRows } from "./ResultsBars.ts"
import { resultsCloud } from "./ResultsCloud.ts"

/**
 * A Poll's results as every results view (Dashboard results page, Presenter
 * View, Embed) shows them: only the total while they are hidden (Hidden
 * Results not yet revealed), otherwise bars for Multiple Choice or a weighted
 * cloud for Word Cloud. `onHide` adds hide buttons to Word Cloud entries, for
 * Facilitator views only. `layout: "rows"` shows Multiple Choice as filled
 * rows instead of bars, for the Embed.
 */
export const resultsView = <M>(
  h: Html.H<M>,
  results: ResultsSnapshot,
  options?: { readonly onHide?: (text: string) => M; readonly layout?: "bars" | "rows" }
) =>
  results.hidden
    ? hiddenResults(h, results)
    : results.kind === "wordCloud"
      ? resultsCloud(h, results, options?.onHide)
      : options?.layout === "rows"
        ? resultsRows(h, results)
        : resultsBars(h, results)
