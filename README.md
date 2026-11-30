# Effect Days 2026 Workshop

The app that runs the Effect Days 2026 workshop, and the sandbox where attendees work on exercises.
See `GLOSSARY.md` for the domain language.

It is a full-stack Effect app in `apps/workshop`:

- `src/api/`: the `HttpApi` definition, shared by the server, the browser and the tests.
- `src/server/`: the API handlers, and the Cloudflare Worker that serves them with a D1 database.
- `src/web/`: the frontend, built with Effect UI and Vite, served by the Worker as static assets.
- `migrations/`: plain SQL migrations, one statement per file.
- `alchemy.run.ts`: the infrastructure (Worker and D1 database), defined with Alchemy.

The handlers only depend on Effect's `SqlClient`, so the same code runs on D1 and on SQLite.

## Requirements

Node 24.11 or later, and pnpm. With Nix, `nix develop` gives you both.

```sh
pnpm install
```

## Run locally

```sh
pnpm dev
```

This builds the frontend and starts `alchemy dev`, which runs the Worker on your machine in workerd with a local D1
database, at http://localhost:1337. It needs no Cloudflare account. Local data lives in `apps/workshop/.alchemy/`;
delete that folder to start from an empty database.

The Worker reloads when server code changes. After changing frontend code, stop and run `pnpm dev` again.

## Deploy to Cloudflare

Log in once (browser OAuth or an API token), then deploy:

```sh
pnpm --filter @workshop/app exec alchemy profile edit --add Cloudflare
pnpm run deploy                # or: pnpm run deploy -- --stage prod
```

Use `pnpm run deploy`, not `pnpm deploy`, which is a built-in pnpm command. The deploy builds the frontend, creates the
Worker and the D1 database, applies new migrations, and prints the Worker URL. Alchemy keeps its state in
`apps/workshop/.alchemy/`, so deploy from the same machine each time. `alchemy destroy` deletes everything, data
included.

## Test

```sh
pnpm test
```

Tests run the real API Layer in-process on Node, against a fresh in-memory SQLite database per test, and call it through
the typed `HttpApi` client. `apps/workshop/test/TestApp.ts` is that harness.

## Check

```sh
pnpm check
```

Formats, lints and type-checks the whole workspace.

## Migrations

Add a file to `apps/workshop/migrations/` named `NNNN_description.sql`, numbered after the last one. Keep to one SQL
statement per file: the test harness runs each file as a single statement. Never edit a migration that has been
deployed; add a new one. D1 has no transactions, so don't use `sql.withTransaction` in app code.
