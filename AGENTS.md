# AGENTS.md

Live audience polling for the Effect Days 2026 workshop: a full-stack Effect app deployed to Cloudflare. See `README.md` for running locally and deploying.

## Layout

- `packages/domain/`: shared domain models and the `HttpApi` definition (`@workshop/domain`), used by the server, the browser and the tests.
- `apps/workshop/src/server/`: the API handlers, the Workshop room service, the stateless Worker that hosts the `HttpApi` (live updates as SSE), and the SQLite-backed `WorkshopObject` Durable Object that holds state and fans out live updates over DO RPC.
- `apps/workshop/src/web/`: the frontend, built with Effect UI and Vite.
- `apps/workshop/test/`: integration tests that run the real API in-process against Node SQLite.
- `apps/workshop/alchemy.run.ts`: the infrastructure, defined with Alchemy.

## Commands

Run from the repo root with pnpm.

- `pnpm check`: format check, lint and typecheck. Run it before handing work back.
- `pnpm test`: the test suite.
- `pnpm fmt` / `pnpm fmt:fix`: check or apply formatting.
- `pnpm lint` / `pnpm lint:fix`: check or apply lint fixes.

## Effect guidance

Before writing or changing Effect code, read `node_modules/effect/AGENTS.md` (the Effect package's own guide for the installed version) and follow it, including the topic guides it links to under `node_modules/effect/ai-docs/`. The root `package.json` depends on `effect` only so that these paths exist; keep it on the same catalog version as the apps.

## Telemetry

`pnpm dev` exports the app's traces, logs and metrics to one of two local backends, depending on the developer's setup:
the Grafana stack in Docker (query it with `gcx` from the repo root) or motel, which needs no Docker (query its HTTP API
at http://127.0.0.1:27686). Check which one is in use before querying. See `docs/agents/telemetry.md`.
