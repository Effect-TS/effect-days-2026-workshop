# Testing and checks

For developers and agents running tests, formatting, linting, or typechecking before handing work back.

## Commands

Run all commands from the repository root with `pnpm`.

| Command                                   | What it runs                                                                     |
| ----------------------------------------- | -------------------------------------------------------------------------------- |
| `pnpm check`                              | Runs `pnpm fmt`, `pnpm lint`, and `pnpm typecheck`. Run before handing work back |
| `pnpm test`                               | Runs the test suite across every workspace package (`pnpm --recursive test`)     |
| `pnpm --filter @workshop/app test <name>` | Runs matching test files in `@workshop/app`, e.g. `test Joining`                 |
| `pnpm fmt`                                | Checks formatting with `dprint`                                                  |
| `pnpm fmt:fix`                            | Applies formatting with `dprint` (including `scripts/stack-chains.mjs`)          |
| `pnpm lint`                               | Runs type-aware linting with `effect-tsgo oxlint`                                |
| `pnpm lint:fix`                           | Applies lint fixes with `effect-tsgo oxlint --fix`                               |
| `pnpm typecheck`                          | Runs `effect-tsgo tsrs --build`                                                  |

## How tests run

Integration tests in `apps/workshop/test/` run the real API Layer in-process on Node. Each test creates a fresh in-memory SQLite database (`@effect/sql-sqlite-node`) for the Workshop room service and calls endpoints through typed `HttpApi` clients. See [portable SQLite](../architecture/overview.md#portable-sqlite) for why the same server code runs on both Node and Durable Object SQLite.

`apps/workshop/test/TestApp.ts` is the test harness. It is exported as `@workshop/app/TestApp` so other workspace packages, such as `@workshop/slidev-addon`, can run their tests against the real API as well.

For frontend test placement and fixtures, see [web app structure](../architecture/web-app.md#tests).

## Formatting and `stack-chains.mjs`

`dprint.json` formats TypeScript, JavaScript, JSON, Markdown, Vue, HTML, CSS, and YAML across the workspace.

For non-test `.ts` and `.tsx` files in `apps/workshop/src/web/`, `dprint` also invokes `scripts/stack-chains.mjs`. That formatter keeps the start of a method chain on the first line and places each following call on its own line so Effect UI views read as a tree. Run `pnpm fmt:fix` rather than laying chains out by hand.
