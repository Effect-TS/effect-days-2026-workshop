# 01: Walking skeleton on the new architecture

**What to build:** Replace the registration app with the bones of the polling app. A request to the Worker reaches one SQLite-backed Durable Object that hosts the Workshop room service. A Facilitator (identified by the stand-in identity, since Cloudflare Access comes in ticket 08) can create a Presentation with one Multiple Choice Poll through the API and see it listed on a bare Dashboard. The new in-process test harness drives this through the `HttpApi`. The app runs under `alchemy dev` and deploys. See the spec's Architecture and Testing Decisions sections, and ADR 0003.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The registration feature is gone end to end: Participant registration, Display Names, Transfer Codes, Open/Closed Registration, the Facilitator Secret, sessions, D1 migrations, the D1 resource, the old domain API, the old pages and the old tests
- [ ] The Workshop room service depends only on `SqlClient` (and a clock), migrates its own schema, and runs inside a SQLite-backed Durable Object with a fixed name and a Western Europe location hint
- [ ] The Worker serves the built frontend as static assets and forwards `HttpApi` calls to the Durable Object
- [ ] A Facilitator identity service exists with a stand-in implementation that trusts a plain header carrying an email; Facilitator endpoints fail with `Unauthorized` without it
- [ ] Facilitators can create a Presentation, add a Multiple Choice Poll (question plus 2 to 10 option labels) and list Presentations with their Polls in order
- [ ] A bare Dashboard page lists Presentations and Polls and can create both
- [ ] The test harness runs the real `ApiLayer` in-process against `@effect/sql-sqlite-node`, with typed clients and one cookie jar per client, and covers creating and listing
- [ ] The choice of Durable Object SQL client (`@effect/sql-sqlite-do` or plain `storage.sql`) and whether `alchemy dev` emulates DO SQLite are settled and noted in a comment on this ticket
- [ ] `pnpm check` and `pnpm test` pass, and `pnpm dev` serves the Dashboard locally
