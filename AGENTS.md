# AGENTS.md

Live audience polling for the Effect Days 2026 workshop, built with Effect and deployed to Cloudflare. Human setup and overview live in [README.md](./README.md).

## Always

- Run `pnpm check` before handing work back, and `pnpm test` when behaviour changes.
- Never edit or import from `.repos/`. It holds read-only vendored source.
- Before writing Effect code, read [`.repos/effect/LLMS.md`](./.repos/effect/LLMS.md) and look up unsure APIs in `.repos/effect/` instead of guessing or searching the web.
- Never merge `demo/lsp-bugs` or `exercise/*`. When a change touches code they build on, rebase and re-check them per [branches.md](./docs/workshops/afternoon/branches.md).

## Commands

Run from the repo root. See [testing-and-checks.md](./docs/development/testing-and-checks.md) for details.

- `pnpm check` runs format, lint and typecheck. Fix issues with `pnpm fmt:fix` and `pnpm lint:fix`.
- `pnpm test` runs the whole suite. Run one file with `pnpm --filter @workshop/app test <name>`.

## Where to look

| If you're...                                    | Read                                                                                                                                                          |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Learning the layout or server code              | [overview.md](./docs/architecture/overview.md)                                                                                                                |
| Changing `apps/workshop/src/web/`               | [web-app.md](./docs/architecture/web-app.md), [effect-guidance.md](./docs/agents/effect-guidance.md)                                                          |
| Writing or changing Effect code                 | [effect-guidance.md](./docs/agents/effect-guidance.md)                                                                                                        |
| Editing `apps/workshop/alchemy.run.ts`          | [effect-guidance.md#alchemy](./docs/agents/effect-guidance.md#alchemy)                                                                                        |
| Changing the SQLite schema                      | [migrations.md](./docs/development/migrations.md)                                                                                                             |
| Debugging the running app or querying telemetry | [telemetry.md](./docs/agents/telemetry.md), [effect-ui MCP](./docs/agents/effect-guidance.md#debugging-the-running-web-app)                                   |
| Running locally, telemetry stack or deploying   | [running-locally.md](./docs/development/running-locally.md), [telemetry.md](./docs/development/telemetry.md), [deploying.md](./docs/development/deploying.md) |
| Bumping `effect` or `alchemy`                   | [vendored-source.md](./docs/development/vendored-source.md)                                                                                                   |
| Working on the Slidev deck or addon             | [apps/slides/README.md](./apps/slides/README.md), [packages/slidev-addon/README.md](./packages/slidev-addon/README.md)                                        |
| Working on lectures, exercises or branches      | [docs/workshops/README.md](./docs/workshops/README.md)                                                                                                        |
