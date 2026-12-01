import type { PollId } from "./Polling.ts"

export type PresenterDirection = "next" | "previous"

/**
 * Where an arrow key in the Presenter View goes: the Poll after or before
 * `current` in the Presentation's order, or `undefined` to stay put. `current`
 * is the Poll on screen, or the last one shown when back on the join screen;
 * `null` (or a Poll no longer in the Presentation) is the join screen before
 * the first Poll.
 */
export function stepPoll(
  pollIds: ReadonlyArray<PollId>,
  current: PollId | null,
  direction: PresenterDirection
): PollId | undefined {
  const index = current === null ? -1 : pollIds.indexOf(current)
  return pollIds[direction === "next" ? index + 1 : index - 1]
}
