# AGENTS.md

Live audience polling for the Effect Days 2026 workshop: a full-stack Effect app deployed to Cloudflare. See `README.md` for running locally and deploying.

## Layout

- `packages/domain/`: shared domain models and the `HttpApi` definition (`@workshop/domain`), used by the server, the browser and the tests.
- `apps/workshop/src/server/`: the API handlers, the Workshop room service, the stateless Worker that hosts the `HttpApi` (live updates as SSE), and the SQLite-backed `WorkshopObject` Durable Object that holds state and fans out live updates over DO RPC.
- `apps/workshop/src/web/`: the frontend, built with Effect UI and Vite: `App.ts` and `routes.ts`, `pages/` mirroring the URLs, and no feature folders. Shared code lives in five top-level folders, `commands/` (Commands several pages run), `services/`, `components/`, `domain/` and `queries/`, each with an `index.ts` barrel imported through its `#` alias (`#commands`, `#services`, `#components`, `#domain`, `#queries`, plus `#routes` for `routes.ts`); pages have no barrel, and none of these folders import each other in a cycle. A component or page that has grown large gets a folder with one file per role (`definition.ts`, `init.ts`, `commands.ts`, `update.ts`, `subscriptions.ts`, `view.ts`) and a file named for it that only assembles them, as `pages/dashboard/` does; view pieces only it uses are fragments of its definition, in lowerCamelCase. Tests (Stories, Scenes, Plays) sit beside their sources, with shared fixtures in `testing/`.
- `apps/workshop/test/`: integration tests that run the real API in-process against Node SQLite.
- `apps/workshop/alchemy.run.ts`: the infrastructure, defined with Alchemy.

## Commands

Run from the repo root with pnpm.

- `pnpm check`: format check, lint and typecheck. Run it before handing work back.
- `pnpm test`: the test suite.
- `pnpm fmt` / `pnpm fmt:fix`: check or apply formatting with dprint, configured as in the Effect repo. In `apps/workshop/src/web/` it also runs `scripts/stack-chains.mjs`, which puts each call after the start of a method chain on its own line, so a view reads as a tree.
- `pnpm lint` / `pnpm lint:fix`: check or apply lint fixes.

## Effect guidance

Before writing or changing Effect code, read `.repos/effect/LLMS.md` and follow it. For any API you are unsure of, read its source, tests and examples in `.repos/effect/` (`packages/effect`, `packages/platform`, `packages/sql`, `packages/ui`, `ai-docs/`) instead of guessing or searching the web. For infrastructure in `alchemy.run.ts`, read `.repos/alchemy-effect/` (`packages/cloudflare`, `examples/`).

The web app follows the project's traits in `.agents/traits/` (check changed files with the Traits tool), and the Effect UI guides in `.repos/effect/ai-docs/src/90_ui/` as its baseline otherwise, not only as API reference. Where a trait and a guide disagree, the trait wins: for example, shared Commands live in `commands/`, and a large component is split by role. Before changing `apps/workshop/src/web/`, read `index.md` and each chapter's `LLMS.md` there, and follow the guide for the kind of change: project structure (`02_composition/70_project-structure.ts`), routing, data and stream queries, the kit, and testing with Stories, Scenes and Plays.

## Vendored source

`.repos/` holds `git subtree` copies of key dependencies at the versions this repo installs: `effect` at the catalog's `effect` version, `alchemy-effect` at the catalog's `alchemy` version. They are read-only reference material:

- Never edit files under `.repos/` or import from them; app code imports from normal package dependencies.
- When you bump `effect` or `alchemy` in `pnpm-workspace.yaml`, update the matching subtree to the same release (see `README.md`).

## Telemetry

`pnpm dev` exports the app's traces, logs and metrics to one of two local backends, depending on the developer's setup:
the Grafana stack in Docker (query it with `gcx` from the repo root) or motel, which needs no Docker (query its HTTP API
at http://127.0.0.1:27686). Check which one is in use before querying. See `docs/agents/telemetry.md`.
