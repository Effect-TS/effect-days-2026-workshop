// No imports, so it can be copied into a deck next to `LivePoll.vue`.

export interface DeckResults {
  readonly pollId: number
  readonly status: "draft" | "active" | "closed"
  readonly kind: "multipleChoice" | "wordCloud"
  readonly question: string
  readonly hidden: boolean
  readonly options: ReadonlyArray<
    { readonly label: string; readonly count: number }
  >
  readonly entries: ReadonlyArray<
    { readonly text: string; readonly count: number }
  >
  readonly total: number
  readonly revision: number
}

export interface ResultRow {
  readonly key: string
  readonly label: string
  readonly count: number
  readonly share: number
  readonly leading: boolean
}

export interface CloudWord {
  readonly text: string
  readonly count: number
  readonly size: number
}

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

/** Snapshots after a reconnect can arrive older than the one shown. */
export function isNewer(
  next: DeckResults,
  current: DeckResults | null
): boolean {
  return current === null || current.pollId !== next.pollId ||
    next.revision >= current.revision
}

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

export function statusLabel(status: DeckResults["status"]): string {
  switch (status) {
    case "active":
      return "Live"
    case "closed":
      return "Closed"
    case "draft":
      return "Not open"
  }
}

export function responsesLabel(total: number): string {
  return `${total} ${total === 1 ? "Response" : "Responses"}`
}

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
  const {
    pollId,
    status,
    kind,
    question,
    hidden,
    options,
    entries,
    total,
    revision
  } = snapshot
  if (
    !isInt(pollId) ||
    (status !== "draft" && status !== "active" && status !== "closed") ||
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
    status,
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

/**
 * Whether a live stream that closed answers 404 because its Poll was deleted.
 * An `EventSource` doesn't expose the status, so ask again and hang up as soon
 * as the headers arrive.
 */
export async function streamGone(
  url: string,
  fetchUrl: typeof fetch = fetch
): Promise<boolean> {
  const controller = new AbortController()
  try {
    const response = await fetchUrl(url, { signal: controller.signal })
    return response.status === 404
  } catch {
    return false
  } finally {
    controller.abort()
  }
}
