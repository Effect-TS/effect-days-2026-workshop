import type { EntryResult, ResultsSnapshot } from "@workshop/domain"
import { Array, Result } from "effect"
import type { Html } from "effect/ui/html"
import { Button } from "effect/ui/kit"

/** Font sizes (in `em`) of the least and most given entries. */
const MIN_SIZE = 1
const MAX_SIZE = 3.5

/**
 * Word Cloud results: each entry sized by how often it was given, the most
 * given in the middle, then the total number of Responses. With `onHide`,
 * each entry gets a button that hides it (Dashboard results page and
 * Presenter View). Size it from the surrounding CSS.
 */
export const ResultsCloud = <M>(
  h: Html.H<M>,
  results: ResultsSnapshot,
  options?: { readonly onHide?: ((text: string) => M) | undefined }
) => {
  const onHide = options?.onHide
  const most = Math.max(
    1,
    ...Array.map(results.entries, (entry) => entry.count)
  )

  return h.div.class("results-cloud").children(
    Array.isReadonlyArrayEmpty(results.entries)
      ? h.p.class("cloud-empty").children("No entries yet.")
      : h.ul.class("cloud").children(
        Array.map(centreOut(results.entries), (entry) =>
          h.li
            .class("cloud-entry")
            .attr("style", `font-size: ${size(entry.count, most)}em`)
            .attr("title", `${entry.text}: ${entry.count}`)
            .children(
              h.span.class("cloud-text").children(entry.text),
              onHide === undefined
                ? null
                : Button(h, { onPress: onHide(entry.text) })
                  .class("cloud-hide")
                  .attr("aria-label", `Hide "${entry.text}"`)
                  .attr("title", `Hide "${entry.text}"`)
                  .children("×")
            ))
      ),
    h.p.class("results-total").children(
      `${results.total} ${results.total === 1 ? "Response" : "Responses"}`
    )
  )
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function size(count: number, most: number): number {
  if (most <= 1) {
    return MIN_SIZE
  }

  return Math.round(
    (MIN_SIZE + ((MAX_SIZE - MIN_SIZE) * (count - 1)) / (most - 1)) * 100
  ) / 100
}

/** Entries come most given first; alternate them out from the middle so the biggest sit in the centre. */
function centreOut(
  entries: ReadonlyArray<EntryResult>
): ReadonlyArray<EntryResult> {
  const [right, left] = Array.partition(
    entries,
    (
      entry,
      index
    ) => (index % 2 === 0 ? Result.succeed(entry) : Result.fail(entry))
  )

  return Array.appendAll(Array.reverse(left), right)
}
