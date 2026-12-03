import type { Html } from "effect/ui/html"
import type { ResultsSnapshot } from "@workshop/domain"
import { hiddenResults, resultsBars } from "./ResultsBars.ts"
import { resultsCloud } from "./ResultsCloud.ts"

/**
 * A Poll's results as every results view (Dashboard results page, Presenter
 * View, Embed) shows them: only the total while they are hidden (Hidden
 * Results not yet revealed), otherwise bars for Multiple Choice or a weighted
 * cloud for Word Cloud. `onHide` adds hide buttons to Word Cloud entries, for
 * Facilitator views only.
 */
export const resultsView = <M>(
  h: Html.H<M>,
  results: ResultsSnapshot,
  options?: { readonly onHide?: (text: string) => M }
) => {
  if (results.hidden) {
    return hiddenResults(h, results)
  } else if (results.kind === "wordCloud") {
    return resultsCloud(h, results, options?.onHide)
  } else {
    return resultsBars(h, results)
  }
}
