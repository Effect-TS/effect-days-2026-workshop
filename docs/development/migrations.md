# Migrations

For developers and agents changing the SQLite schema in `apps/workshop/src/server/migrations/`.

## Schema layout

The SQLite schema lives in `apps/workshop/src/server/migrations/`, with one TypeScript file per concern: Presentations and Polls, Responses, Workshop Revision, Participants, and Presenter Tokens. `apps/workshop/src/server/migrations/index.ts` registers all of them. Migrations live in TypeScript rather than `.sql` files so the Durable Object bundle needs no filesystem access.

`WorkshopRoom` applies all migrations with `effect/sql/Migrator` each time the Durable Object starts.

## Rapid-development rule

While the app is in rapid development, keep the migration list minimal:

1. To change an existing table, edit the file that owns that table instead of adding a new migration file.
2. To add a new concern, create a new numbered file in `apps/workshop/src/server/migrations/` and register it in `apps/workshop/src/server/migrations/index.ts`.
3. Bump the version suffix on `WORKSHOP_OBJECT_NAME` in `apps/workshop/src/server/WorkshopObject.ts`, for example from `"workshop-room-v2"` to `"workshop-room-v3"`.

Bumping `WORKSHOP_OBJECT_NAME` makes the next deploy and the next `pnpm dev` start an empty Durable Object. The old Durable Object stays behind with its data unreachable, which drops all existing production and local data. That reset is intentional during rapid development.
