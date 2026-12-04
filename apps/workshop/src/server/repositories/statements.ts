import { Effect } from "effect"
import type { Statement } from "effect/sql"

/**
 * Turns a statement into a repository method that discards its rows. Storage
 * failures are defects: callers only see domain errors.
 */
export const write = <Args extends ReadonlyArray<unknown>>(
  statement: (...args: Args) => Statement.Statement<unknown>
): (...args: Args) => Effect.Effect<void> =>
  Effect.fnUntraced(function*(...args: Args) {
    yield* statement(...args)
  }, Effect.orDie)
