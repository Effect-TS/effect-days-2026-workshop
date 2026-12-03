// No imports, so it can be copied into a deck next to `LivePoll.vue`.
//
// Reordering Polls on the Dashboard changes which slide shows which Poll.

export interface DeckPresentation {
  readonly id: number
  readonly title: string
  readonly polls: ReadonlyArray<
    { readonly id: number; readonly question: string }
  >
}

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

export type PollLookup =
  | { readonly _tag: "Found"; readonly pollId: number }
  | { readonly _tag: "NoPresentation" }
  | { readonly _tag: "NoPoll"; readonly pollCount: number }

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
