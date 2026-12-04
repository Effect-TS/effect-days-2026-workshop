# AGENTS.md

Live audience polling for the Effect Days 2026 workshop: a full-stack Effect app deployed to Cloudflare. See `README.md` for running locally and deploying.

## Layout

- `packages/domain/`: shared domain models and the `HttpApi` definition (`@workshop/domain`), used by the server, the browser and the tests.
- `apps/workshop/src/server/`: the API handlers, the Workshop room service, the stateless Worker that hosts the `HttpApi` (live updates as SSE), and the SQLite-backed `WorkshopObject` Durable Object that holds state and fans out live updates over DO RPC.
  - `WorkshopRoom.ts` holds the room's rules. It reads and writes storage only through the services in `repositories/`, one per table or concern, which turn rows into domain values and treat an `SqlError` as a defect.
  - `RoomChanges.ts` owns the room's transactions. A write records its `WorkshopChange` inside its transaction with `record`; that bumps the revisions and tells listeners (`LiveUpdates`) only after the commit, through `sql.afterCommit`.
- `apps/workshop/src/web/`: the frontend, built with Effect UI and Vite. See [Web app structure](#web-app-structure).
- `apps/workshop/test/`: integration tests that run the real API in-process against Node SQLite. `TestApp.ts` is the harness, exported as `@workshop/app/TestApp` for other packages' tests.
- `packages/slidev-addon/`: a Slidev addon (`@workshop/slidev-addon`) whose Vue components let a deck show live Polls. Its tests run the deck's requests against the real API through `TestApp`. See its `README.md`.
- `apps/slides/`: the workshop's Slidev deck. It depends on `@workshop/slidev-addon` and lists it under `addons:` in `slides.md`.
- `apps/workshop/alchemy.run.ts`: the infrastructure, defined with Alchemy.

## Web app structure

- `App.ts` and `routes.ts` at the root, and `pages/` mirroring the URLs. There are no feature folders.
- Shared code lives in five top-level folders: `commands/` (Commands several pages run), `services/`, `components/`, `domain/` and `queries/`. Each has an `index.ts` barrel, imported through its alias from `apps/workshop/package.json`: `#commands`, `#services`, `#components`, `#domain`, `#queries`, plus `#routes` for `routes.ts`. Pages have no barrel, and these folders never import each other in a cycle.
- A component or page stays in one file until its non-view roles pass about 150 lines or the file passes about 500. Then it gets a folder with one file per role (`definition.ts`, `init.ts`, `commands.ts`, `update.ts`, `subscriptions.ts`, `view.ts`) and a file named for it that only assembles them, as `pages/dashboard/` does. View pieces only it uses are fragments of its definition, named in lowerCamelCase.
- Tests (Stories, Scenes, Plays) sit beside their sources, with shared fixtures in `testing/`.

## Commands

Run from the repo root with pnpm.

- `pnpm check`: format check, lint and typecheck. Run it before handing work back.
- `pnpm test`: the whole test suite. Run one file with `pnpm --filter @workshop/app test <name>`, e.g. `test Joining`.
- `pnpm fmt` / `pnpm fmt:fix`: check or apply formatting with dprint. For non-test files in `apps/workshop/src/web/`, dprint also runs `scripts/stack-chains.mjs`, which puts each call after the start of a method chain on its own line so a view reads as a tree. Run `pnpm fmt:fix` rather than laying chains out by hand.
- `pnpm lint` / `pnpm lint:fix`: check or apply lint fixes.

## Migrations

The schema lives in `apps/workshop/src/server/migrations/`, one file per concern (Polls, Responses, Participants, Presenter Tokens), and `WorkshopRoom` runs them when the Durable Object starts. While the app is in rapid development, keep them minimal: change the file that owns a table instead of adding a migration, and give a new concern its own file. Then bump the version in `WORKSHOP_OBJECT_NAME` (`WorkshopObject.ts`), so the next deploy, and the next `pnpm dev`, start an empty Durable Object. That drops all prod data, which is fine for now.

## Workshop branches

The demo and exercise branches (`demo/lsp-bugs`, `exercise/*`) sit on top of the main line and are never merged. `docs/workshop/branches.md` lists each one with its base, its contents and the exact results its checks should give. When a change touches code those branches build on, rebase them and re-check them as that file describes.

## Effect guidance

Before writing or changing Effect code, read `.repos/effect/LLMS.md` and follow it. For any API you are unsure of, read its source, tests and examples in `.repos/effect/` (`packages/effect`, `packages/platform`, `packages/sql`, `packages/ui`, `ai-docs/`) instead of guessing or searching the web. For infrastructure in `alchemy.run.ts`, read `.repos/alchemy-effect/` (`packages/cloudflare`, `examples/`).

The web app follows the Effect UI guides in `.repos/effect/ai-docs/src/90_ui/` as its baseline, not only as API reference. Where the guides and [Web app structure](#web-app-structure) disagree, the structure above wins: for example, shared Commands live in `commands/`, and a large component is split by role.

Before changing `apps/workshop/src/web/`, read `index.md`, `01_basics/LLMS.md` and `02_composition/LLMS.md` there (project structure is `02_composition/70_project-structure.ts`), then the `LLMS.md` of each chapter the change touches:

- `03_headless`, `11_kit`: headless components and the kit.
- `04_data`: data and stream queries.
- `05_state`, `06_forms`: owning state, forms and files.
- `07_browser`: mounts, page-wide keys, canvas and SVG.
- `08_routing`: routes and URLs.
- `10_testing`: Stories, Scenes and Plays.

## Vendored source

`.repos/` holds read-only `git subtree` copies of `effect` and `alchemy-effect` at the versions the catalog installs. Never edit files there or import from them. When you bump `effect` or `alchemy` in `pnpm-workspace.yaml`, pull the matching subtree release as `README.md` describes.

## Running app

`pnpm dev` exports the app's traces, logs and metrics to a local backend, Grafana or motel depending on the developer's setup. Before querying, follow `docs/agents/telemetry.md` to find out which one is running.

`pnpm dev` also starts the Effect UI devtools, which serve the `effect-ui` MCP server in `.mcp.json` (`http://127.0.0.1:4774/mcp`). Use it to read the running web app's message log. It refuses connections when `pnpm dev` isn't running.
