import { assert } from "@effect/vitest"

/**
 * `expectExact` takes a shared Command by its definition only, since the
 * component maps the Command's result itself, so check its args with this.
 */
export const issuedWith = (args: unknown) =>
(
  { pending }: {
    readonly pending: ReadonlyArray<
      { readonly command: { readonly args: unknown } }
    >
  }
) => assert.deepStrictEqual(pending[0]?.command.args, args)
