# 01: Walking skeleton on the new architecture

**What to build:** Replace the registration app with the bones of the polling app. A request to the Worker reaches one SQLite-backed Durable Object that hosts the Workshop room service. A Facilitator (identified by the stand-in identity, since Cloudflare Access comes in ticket 08) can create a Presentation with one Multiple Choice Poll through the API and see it listed on a bare Dashboard. The new in-process test harness drives this through the `HttpApi`. The app runs under `alchemy dev` and deploys. See the spec's Architecture and Testing Decisions sections, and ADR 0003.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] The registration feature is gone end to end: Participant registration, Display Names, Transfer Codes, Open/Closed Registration, the Facilitator Secret, sessions, D1 migrations, the D1 resource, the old domain API, the old pages and the old tests
- [x] The Workshop room service depends only on `SqlClient` (and a clock), migrates its own schema, and runs inside a SQLite-backed Durable Object with a fixed name and a Western Europe location hint
- [x] The Worker serves the built frontend as static assets and forwards `HttpApi` calls to the Durable Object
- [x] A Facilitator identity service exists with a stand-in implementation that trusts a plain header carrying an email; Facilitator endpoints fail with `Unauthorized` without it
- [x] Facilitators can create a Presentation, add a Multiple Choice Poll (question plus 2 to 10 option labels) and list Presentations with their Polls in order
- [x] A bare Dashboard page lists Presentations and Polls and can create both
- [x] The test harness runs the real `ApiLayer` in-process against `@effect/sql-sqlite-node`, with typed clients and one cookie jar per client, and covers creating and listing
- [x] The choice of Durable Object SQL client (`@effect/sql-sqlite-do` or plain `storage.sql`) and whether `alchemy dev` emulates DO SQLite are settled and noted in a comment on this ticket
- [x] `pnpm check` and `pnpm test` pass, and `pnpm dev` serves the Dashboard locally

## Comments

**Durable Object SQL client: `@effect/sql-sqlite-do` (4.1.7).** It wraps `ctx.storage.sql` as a normal Effect `SqlClient`, so the Workshop room service is the same code in the Durable Object and on `@effect/sql-sqlite-node` in tests. Pass it the whole `storage` (`SqliteClient.layer({ storage: state.raw.storage })`), not just `storage.sql`: with `storage` it implements `sql.withTransaction` on `storage.transaction()` (nested transactions roll back on their own); with only `db`/`sql` transactions fail. Plain `storage.sql` would have meant a second, hand-written query layer for the tests, so it lost. Alchemy also ships `Cloudflare.SqlMigrations` for DO SQLite, but it reads `.sql` files at deploy time and only runs inside a DO, so the schema is migrated with `effect/sql/Migrator` + `Migrator.fromRecord` instead (`src/server/WorkshopRoomMigrations.ts`), which runs the same way in tests.

**`alchemy dev` emulates DO SQLite: yes.** Checked with alchemy 2.0.0-beta.87: `pnpm dev` runs the Worker and the `WorkshopObject` Durable Object in local workerd (no Cloudflare account). Creating a Presentation and a Poll (a multi-statement transaction) through the Worker works, the data survives restarting `alchemy dev`, and it lives in `apps/workshop/.alchemy/local/<worker>-WorkshopObject/*.sqlite` (delete `.alchemy/` to reset). `getByName(..., { locationHint: "weur" })` is accepted locally (the hint only matters on Cloudflare). WebSocket hibernation was not exercised here, since there are no WebSockets yet; ticket 03 should confirm it.

**Not checked:** an actual `alchemy deploy`. The stand-in Facilitator identity is the only one wired in, in dev and deployed alike, and the Dashboard always sends the stand-in header, so a deploy before ticket 08 leaves the Facilitator API open to anyone who sets that header.

