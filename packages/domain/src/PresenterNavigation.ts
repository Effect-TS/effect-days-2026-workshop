import { Array, Option } from "effect"
import type { PollId } from "./Polling.ts"

export type PresenterDirection = "next" | "previous"

export function stepPoll(
  pollIds: ReadonlyArray<PollId>,
  maybeCurrent: Option.Option<PollId>,
  direction: PresenterDirection
): Option.Option<PollId> {
  const maybeIndex = Option.flatMap(
    maybeCurrent,
    (current) => Array.findFirstIndex(pollIds, (id) => id === current)
  )

  return Option.match(maybeIndex, {
    onNone: () => (direction === "next" ? Array.head(pollIds) : Option.none()),
    onSome: (index) =>
      Array.get(pollIds, direction === "next" ? index + 1 : index - 1)
  })
}
