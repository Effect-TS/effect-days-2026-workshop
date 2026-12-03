import type { ResultsSnapshot } from "@workshop/domain"
import type { Html } from "effect/ui/html"
import { HiddenResults, ResultsBars } from "./ResultsBars.ts"
import { ResultsCloud } from "./ResultsCloud.ts"

/**
 * A Poll's results as every results view (Dashboard results page, Presenter
 * View) shows them: only the total while they are hidden (Hidden
 * Results not yet revealed), otherwise bars for Multiple Choice or a weighted
 * cloud for Word Cloud. `onHide` adds hide buttons to Word Cloud entries, for
 * Facilitator views only.
 */
export const ResultsView = <M>(
  h: Html.H<M>,
  results: ResultsSnapshot,
  options?: { readonly onHide?: ((text: string) => M) | undefined }
) => {
  if (results.hidden) {
    return HiddenResults(h, results)
  }

  return results.kind === "wordCloud"
    ? ResultsCloud(h, results, options)
    : ResultsBars(h, results)
}
