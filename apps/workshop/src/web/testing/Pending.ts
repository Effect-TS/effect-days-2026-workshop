/**
 * Checks on the Commands a Story or Scene holds pending. Only tests import
 * this module.
 */
import { assert } from "@effect/vitest"

/**
 * Checks that the first pending Command was issued with `args`. For a shared
 * Command, which `expectExact` takes by its definition only, since the
 * component maps the Command's result itself: `.expectExact(ActivatePoll)
 * .check(issuedWith({ pollId }))`.
 */
export const issuedWith = (args: unknown) =>
(
  { pending }: {
    readonly pending: ReadonlyArray<
      { readonly command: { readonly args: unknown } }
    >
  }
) => assert.deepStrictEqual(pending[0]?.command.args, args)
