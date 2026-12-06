# AGENTS.md

Live audience polling app for the Effect Days 2026 workshop, built with Effect and deployed to Cloudflare. Human setup and the project overview live in [README.md](./README.md).

## Always

- Run `pnpm check` before handing work back, and `pnpm test` when behavior changes.
- Never edit or import from `.repos/`. It holds read-only vendored source.
- Before writing Effect code, read [`.repos/effect/LLMS.md`](./.repos/effect/LLMS.md). When you are unsure about an API, look it up in `.repos/effect/` instead of guessing or searching the web.
- Never merge `demo/lsp-bugs` or `exercise/*`. When a change touches code they build on, rebase and re-check them following [branches.md](./docs/workshops/afternoon/branches.md).

## Commands

Run these from the repo root. See [testing-and-checks.md](./docs/development/testing-and-checks.md) for details.

- `pnpm check` runs formatting, linting, and typechecking. Fix issues with `pnpm fmt:fix` and `pnpm lint:fix`.
- `pnpm test` runs the whole suite. Run one file with `pnpm --filter @workshop/app test <name>`.

## Where to look

| If you're...                                             | Read                                                                                                                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Learning the layout or server code                       | [overview.md](./docs/architecture/overview.md)                                                                                                                |
| Changing `apps/workshop/src/web/`                        | [web-app.md](./docs/architecture/web-app.md), [effect-guidance.md](./docs/agents/effect-guidance.md)                                                          |
| Writing or changing Effect code                          | [effect-guidance.md](./docs/agents/effect-guidance.md)                                                                                                        |
| Editing `apps/workshop/alchemy.run.ts`                   | [effect-guidance.md#alchemy](./docs/agents/effect-guidance.md#alchemy)                                                                                        |
| Changing the SQLite schema                               | [migrations.md](./docs/development/migrations.md)                                                                                                             |
| Debugging the running app or querying telemetry          | [telemetry.md](./docs/agents/telemetry.md), [effect-ui MCP](./docs/agents/effect-guidance.md#debugging-the-running-web-app)                                   |
| Running locally, using the telemetry stack, or deploying | [running-locally.md](./docs/development/running-locally.md), [telemetry.md](./docs/development/telemetry.md), [deploying.md](./docs/development/deploying.md) |
| Bumping `effect` or `alchemy`                            | [vendored-source.md](./docs/development/vendored-source.md)                                                                                                   |
| Working on the Slidev deck or addon                      | [apps/slides/README.md](./apps/slides/README.md), [packages/slidev-addon/README.md](./packages/slidev-addon/README.md)                                        |
| Working on lectures, exercises, or branches              | [docs/workshops/afternoon/README.md](./docs/workshops/afternoon/README.md)                                                                                    |
