/**
 * How a Slidev deck finds its Polls (ADR 0005).
 *
 * The deck's setup slide (`<WorkshopSetup>`) binds the deck to one
 * Presentation. Each `<LivePoll :poll="n" />` then shows the nth Poll of that
 * Presentation, in the Dashboard's order, counting from 1. Reordering Polls on
 * the Dashboard changes which slide shows which Poll.
 *
 * This file has no imports so it can be copied into a deck next to
 * `LivePoll.vue`.
 */

/** A Presentation as `GET /api/embed/presentations` returns it, keeping only what the deck reads. */
export interface DeckPresentation {
  readonly id: number
  readonly title: string
  readonly polls: ReadonlyArray<
    { readonly id: number; readonly question: string }
  >
}

/** The Presentations in a `GET /api/embed/presentations` body, or null when it isn't one. */
export function decodePresentations(
  body: unknown
): ReadonlyArray<DeckPresentation> | null {
  if (!Array.isArray(body)) return null

  const presentations: Array<DeckPresentation> = []
  for (const item of body) {
    const presentation = decodePresentation(item)
    if (presentation === null) return null
    presentations.push(presentation)
  }

  return presentations
}

/** Which Poll a `<LivePoll>` slide shows, or why it shows none. */
export type PollLookup =
  | { readonly _tag: "Found"; readonly pollId: number }
  | { readonly _tag: "NoPresentation" }
  | { readonly _tag: "NoPoll"; readonly pollCount: number }

/** The Poll at `position` (from 1) in the Presentation with `presentationId`. */
export function pollAtPosition(
  presentations: ReadonlyArray<DeckPresentation>,
  presentationId: number,
  position: number
): PollLookup {
  const presentation = presentations.find((p) => p.id === presentationId)
  if (presentation === undefined) return { _tag: "NoPresentation" }

  const poll = Number.isInteger(position)
    ? presentation.polls[position - 1]
    : undefined
  return poll === undefined
    ? { _tag: "NoPoll", pollCount: presentation.polls.length }
    : { _tag: "Found", pollId: poll.id }
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function decodePresentation(item: unknown): DeckPresentation | null {
  if (typeof item !== "object" || item === null) return null

  const id: unknown = Reflect.get(item, "id")
  const title: unknown = Reflect.get(item, "title")
  const polls: unknown = Reflect.get(item, "polls")
  if (
    typeof id !== "number" || typeof title !== "string" || !Array.isArray(polls)
  ) return null

  const decodedPolls: Array<
    { readonly id: number; readonly question: string }
  > = []
  for (const poll of polls) {
    if (typeof poll !== "object" || poll === null) return null

    const pollId: unknown = Reflect.get(poll, "id")
    const question: unknown = Reflect.get(poll, "question")
    if (typeof pollId !== "number" || typeof question !== "string") return null

    decodedPolls.push({ id: pollId, question })
  }

  return { id, title, polls: decodedPolls }
}
