import type { ResultsSnapshot } from "@workshop/domain"
import type { Html } from "effect/ui/html"
import { hiddenResults, resultsBars } from "./resultsBars.ts"
import { resultsCloud } from "./resultsCloud.ts"

export const resultsView = <M>(
  h: Html.H<M>,
  results: ResultsSnapshot,
  options?: { readonly onHide?: ((text: string) => M) | undefined }
) => {
  if (results.hidden) {
    return hiddenResults(h, results)
  }

  return results.kind === "wordCloud"
    ? resultsCloud(h, results, options)
    : resultsBars(h, results)
}
