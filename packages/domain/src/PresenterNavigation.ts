import { Array, Option } from "effect"
import type { PollId } from "./Polling.ts"

export type PresenterDirection = "next" | "previous"

/**
 * Where an arrow key in the Presenter View goes: the Poll after or before
 * the current one in the Presentation's order, or none to stay put. The
 * current Poll is the one on screen, or the last one shown when back on the
 * join screen; none (or a Poll no longer in the Presentation) is the join
 * screen before the first Poll.
 */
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
