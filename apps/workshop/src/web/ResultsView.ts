import type { Html } from "@effect/ui/html"
import type { ResultsSnapshot } from "@workshop/domain"
import { resultsBars } from "./ResultsBars.ts"
import { resultsCloud } from "./ResultsCloud.ts"

/**
 * A Poll's results, drawn the way its kind needs: bars for Multiple Choice, a
 * weighted cloud for Word Cloud. Every results view (Dashboard results page,
 * Presenter View, Embed) goes through here. `onHide` adds hide buttons to
 * Word Cloud entries, for Facilitator views only.
 */
export const resultsView = <M>(
  h: Html.H<M>,
  results: ResultsSnapshot,
  options?: { readonly onHide?: (text: string) => M }
) => (results.kind === "wordCloud" ? resultsCloud(h, results, options?.onHide) : resultsBars(h, results))
