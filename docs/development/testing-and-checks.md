# Testing and checks

For developers and agents running tests, formatting, linting, or typechecking before handing work back.

## Commands

Run all commands from the repository root with `pnpm`.

| Command                                   | What it runs                                                                           |
| ----------------------------------------- | -------------------------------------------------------------------------------------- |
| `pnpm check`                              | Runs `pnpm fmt`, `pnpm lint`, and `pnpm typecheck`. Run this before handing work back. |
| `pnpm test`                               | Runs every workspace package's test suite through `pnpm --recursive test`.             |
| `pnpm --filter @workshop/app test <name>` | Runs matching test files in `@workshop/app`, such as `test Joining`.                   |
| `pnpm fmt`                                | Checks formatting with `dprint`.                                                       |
| `pnpm fmt:fix`                            | Formats files with `dprint`, including `scripts/stack-chains.mjs`.                     |
| `pnpm lint`                               | Runs type-aware linting with `effect-tsgo oxlint`.                                     |
| `pnpm lint:fix`                           | Applies lint fixes with `effect-tsgo oxlint --fix`.                                    |
| `pnpm typecheck`                          | Typechecks the workspace with `effect-tsgo tsrs --build`.                              |

## How tests run

Integration tests in `apps/workshop/test/` run the real API Layer in-process on Node. Each test creates a fresh in-memory SQLite database with `@effect/sql-sqlite-node` for the Workshop room service, then calls endpoints through typed `HttpApi` clients. See [portable SQLite](../architecture/overview.md#portable-sqlite) for why the same server code runs on both Node and Durable Object SQLite.

`apps/workshop/test/TestApp.ts` sets up that in-process test app. `@workshop/app` exports it as `@workshop/app/TestApp`, so other workspace packages like `@workshop/slidev-addon` can test against the real API too.

For frontend test placement and fixtures, see [web app structure](../architecture/web-app.md#tests).

## Formatting and `stack-chains.mjs`

`dprint`, configured in `dprint.json`, formats TypeScript, JavaScript, JSON, Markdown, Vue, HTML, CSS, and YAML across the workspace.

For non-test `.ts` and `.tsx` files in `apps/workshop/src/web/`, `dprint` also runs `scripts/stack-chains.mjs`. It keeps the start of a method chain on the first line and puts each following call on its own line, so Effect UI views read as a tree. Run `pnpm fmt:fix` instead of laying chains out by hand.
