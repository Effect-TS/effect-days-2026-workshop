# Architecture overview

Start here if you are getting oriented in the repo or changing server code. Read this before editing packages, API handlers, Durable Object code, or storage.

## Packages and apps

- [`packages/domain/`](../../packages/domain/): shared domain models and the `HttpApi` definition in `@workshop/domain`, used by the server, browser, and tests.
- [`apps/workshop/src/server/`](../../apps/workshop/src/server/): API handlers, the Workshop room service, the stateless Worker, and the SQLite-backed `WorkshopObject` Durable Object.
- [`apps/workshop/src/web/`](../../apps/workshop/src/web/): the Effect UI and Vite frontend, which the Worker serves as static assets from `dist/`. See [web-app.md](./web-app.md) for layout rules.
- [`apps/workshop/test/`](../../apps/workshop/test/): in-process integration tests and the `@workshop/app/TestApp` harness. See [testing-and-checks.md](../development/testing-and-checks.md#how-tests-run).
- [`apps/workshop/alchemy.run.ts`](../../apps/workshop/alchemy.run.ts): Alchemy definitions for the Cloudflare Worker, Durable Object, Access protection, and local telemetry container. See [effect-guidance.md#alchemy](../agents/effect-guidance.md#alchemy).
- [`packages/slidev-addon/`](../../packages/slidev-addon/): the `@workshop/slidev-addon` package, whose Vue components render live Polls in Slidev. Its tests run the deck's requests against the real API through `TestApp`. See [its README](../../packages/slidev-addon/README.md).
- [`apps/slides/`](../../apps/slides/): the workshop's Slidev deck. It depends on `@workshop/slidev-addon` and lists it under `addons:` in [`slides.md`](../../apps/slides/slides.md). See [its README](../../apps/slides/README.md).

## Request and live update flow

Requests enter through the stateless Worker in [`Worker.ts`](../../apps/workshop/src/server/Worker.ts). Static files come from `./dist` with single-page-application fallback, while `/api/*` routes run the Worker first.

1. **HTTP API and auth.** `Worker.ts` builds `ApiLayer` from [`Api.ts`](../../apps/workshop/src/server/Api.ts), which implements the `HttpApi` from [`packages/domain/src/Api.ts`](../../packages/domain/src/Api.ts). Middleware verifies Facilitator, Participant, or Presenter Token credentials before calling handlers.
2. **Worker to Durable Object RPC.** [`WorkshopObjectClient.ts`](../../apps/workshop/src/server/WorkshopObjectClient.ts) provides `WorkshopRoom`, `PresenterTokens`, and `LiveUpdates` to the Worker. It forwards calls over Durable Object RPC to the single `WorkshopObject` instance named by `WORKSHOP_OBJECT_NAME` in [`WorkshopObject.ts`](../../apps/workshop/src/server/WorkshopObject.ts).
3. **Domain rules and storage.** Inside `WorkshopObject.ts`, [`WorkshopRoom.ts`](../../apps/workshop/src/server/WorkshopRoom.ts) enforces the room's rules. It reads and writes SQLite only through the repository services in [`repositories/`](../../apps/workshop/src/server/repositories/), one per table or concern: `JoinCodes.ts`, `Participants.ts`, `Polls.ts`, `Presentations.ts`, and `Responses.ts`. Repositories turn rows into domain values and treat `SqlError` as a defect.
4. **Transactions and post-commit events.** [`RoomChanges.ts`](../../apps/workshop/src/server/RoomChanges.ts) owns the room's SQL transactions. A write calls `record` with a `WorkshopChange` inside `RoomChanges.transaction`, which bumps the Workshop revision and any affected Poll revisions. Once the transaction commits, `sql.afterCommit` notifies change listeners.
5. **Live update fan-out.** Inside `WorkshopObject.ts`, [`LiveUpdates.ts`](../../apps/workshop/src/server/LiveUpdates.ts) subscribes to those post-commit changes. It batches them over `BATCH_WINDOW` and pushes fresh snapshots to subscribed Participants, Polls, and Presentations. The Durable Object streams those messages back over DO RPC, and `Api.ts` serves them to browsers and Slidev decks as Server-Sent Events.

## Portable SQLite

`WorkshopRoom`, `RoomChanges`, `PresenterTokens`, and the repositories depend only on Effect's `SqlClient`. In production and `pnpm dev`, [`WorkshopObject.ts`](../../apps/workshop/src/server/WorkshopObject.ts) provides Durable Object SQLite through `@effect/sql-sqlite-do`. In tests, [`TestApp.ts`](../../apps/workshop/test/TestApp.ts) provides an in-memory Node SQLite database through `@effect/sql-sqlite-node` and runs `ApiLayer` in-process without workerd.

For schema changes, see [migrations.md](../development/migrations.md). For running tests, see [testing-and-checks.md](../development/testing-and-checks.md).
