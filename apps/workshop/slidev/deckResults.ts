/**
 * A Poll's live results as a Slidev deck reads them (ADR 0005).
 *
 * `<LivePoll>` follows `GET /api/live/polls/:pollId`, the public Server-Sent
 * Events stream the Dashboard's results page also reads. Each `message` event
 * carries `{ "_tag": "ResultsSnapshot", "snapshot": … }` as JSON: the Poll's
 * full results, starting with the current ones on every (re)connect. Keep the
 * snapshot with the highest `revision`.
 *
 * This file has no imports so it can be copied into a deck next to
 * `LivePoll.vue`.
 */

/** A Poll's results, keeping only what the deck shows. */
export interface DeckResults {
  readonly pollId: number
  readonly kind: "multipleChoice" | "wordCloud"
  readonly question: string
  /** True while Hidden Results are on and not yet revealed: only `total` is sent. */
  readonly hidden: boolean
  readonly options: ReadonlyArray<
    { readonly label: string; readonly count: number }
  >
  /** Most given first. */
  readonly entries: ReadonlyArray<
    { readonly text: string; readonly count: number }
  >
  readonly total: number
  readonly revision: number
}

/** One Multiple Choice option as a filled row. */
export interface ResultRow {
  /** "A", "B", … */
  readonly key: string
  readonly label: string
  readonly count: number
  /** Whole percent of every Response. */
  readonly share: number
  /** One of the most chosen options (every one, when tied), once anyone has answered. */
  readonly leading: boolean
}

/** One Word Cloud entry, sized in `em` by how often it was given. */
export interface CloudWord {
  readonly text: string
  readonly count: number
  readonly size: number
}

/** The results in one SSE `message` event's data, or null when it isn't a results snapshot. */
export function decodeResultsMessage(data: unknown): DeckResults | null {
  let body: unknown
  try {
    body = typeof data === "string" ? JSON.parse(data) : data
  } catch {
    return null
  }
  if (!isObject(body) || body._tag !== "ResultsSnapshot") return null
  return decodeResults(body.snapshot)
}

/** Whether `next` should replace `current`: snapshots after a reconnect can arrive older than the one shown. */
export function isNewer(
  next: DeckResults,
  current: DeckResults | null
): boolean {
  return current === null || current.pollId !== next.pollId ||
    next.revision >= current.revision
}

/** The Multiple Choice options as rows, in the Poll's order. */
export function resultRows(results: DeckResults): ReadonlyArray<ResultRow> {
  const top = Math.max(0, ...results.options.map((option) => option.count))
  return results.options.map((option, index) => ({
    key: String.fromCharCode(65 + index),
    label: option.label,
    count: option.count,
    share: percent(option.count, results.total),
    leading: top > 0 && option.count === top
  }))
}

/** The Word Cloud entries, sized by count, with the most given in the middle. */
export function cloudWords(results: DeckResults): ReadonlyArray<CloudWord> {
  const most = Math.max(1, ...results.entries.map((entry) => entry.count))
  const left: Array<CloudWord> = []
  const right: Array<CloudWord> = []
  results.entries.forEach((entry, i) =>
    (i % 2 === 0 ? right : left).push({
      text: entry.text,
      count: entry.count,
      size: wordSize(entry.count, most)
    })
  )
  return [...left.reverse(), ...right]
}

/** "1 Response", "12 Responses". */
export function responsesLabel(total: number): string {
  return `${total} ${total === 1 ? "Response" : "Responses"}`
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** Font sizes (in `em`) of the least and most given Word Cloud entries. */
const MIN_SIZE = 1
const MAX_SIZE = 3.5

function wordSize(count: number, most: number): number {
  if (most <= 1) return MIN_SIZE
  return Math.round(
    (MIN_SIZE + ((MAX_SIZE - MIN_SIZE) * (count - 1)) / (most - 1)) * 100
  ) / 100
}

function percent(count: number, total: number): number {
  return total === 0 ? 0 : Math.round((count / total) * 100)
}

function decodeResults(snapshot: unknown): DeckResults | null {
  if (!isObject(snapshot)) return null
  const { pollId, kind, question, hidden, options, entries, total, revision } =
    snapshot
  if (
    !isInt(pollId) ||
    (kind !== "multipleChoice" && kind !== "wordCloud") ||
    typeof question !== "string" ||
    typeof hidden !== "boolean" ||
    !Array.isArray(options) ||
    !Array.isArray(entries) ||
    !isInt(total) ||
    !isInt(revision)
  ) {
    return null
  }
  const decodedOptions: Array<DeckResults["options"][number]> = []
  for (const option of options) {
    // `count` is left out while the results are hidden.
    if (!isObject(option) || typeof option.label !== "string") return null
    const count = option.count ?? 0
    if (!isInt(count)) return null
    decodedOptions.push({ label: option.label, count })
  }
  const decodedEntries: Array<DeckResults["entries"][number]> = []
  for (const entry of entries) {
    if (
      !isObject(entry) || typeof entry.text !== "string" || !isInt(entry.count)
    ) return null
    decodedEntries.push({ text: entry.text, count: entry.count })
  }
  return {
    pollId,
    kind,
    question,
    hidden,
    options: decodedOptions,
    entries: decodedEntries,
    total,
    revision
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function isInt(value: unknown): value is number {
  return Number.isInteger(value)
}
