# Effect Days 2026 Workshop

The app that runs the Effect Days 2026 workshop, and the sandbox where attendees work on exercises.
See `GLOSSARY.md` for the domain language.

It is a full-stack Effect app in `apps/workshop` with shared domain models in `packages/domain`:

- `packages/domain/`: the shared domain models and `HttpApi` definition (`@workshop/domain`), used by the server, the browser, and the tests.
- `apps/workshop/src/server/`: the API handlers, and the Cloudflare Worker that serves them with a D1 database.
- `apps/workshop/src/web/`: the frontend, built with Effect UI and Vite, served by the Worker as static assets.
- `apps/workshop/migrations/`: plain SQL migrations.
- `apps/workshop/alchemy.run.ts`: the infrastructure (Worker and D1 database), defined with Alchemy.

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

Local config defaults to `JOIN_CODE=effect-days-2026` and `FACILITATOR_SECRET=dev-facilitator`, so you can sign in as
a Facilitator immediately on the Facilitator tab and open Registration from the Join Screen.

The Worker reloads when server code changes. After changing frontend code, stop and run `pnpm dev` again.

## Deploy to Cloudflare

Production (`--stage prod`) stores Alchemy state on Cloudflare (`Cloudflare.state()`), loads `JOIN_CODE` and
`FACILITATOR_SECRET` from Infisical (`effect-days-2026-workshop-x6rz` / `prod`), and attaches the custom domain
`workshop.effect.website`.

For the first manual deploy, configure both Alchemy profiles and run:

```sh
pnpm --filter @workshop/app exec alchemy profile edit --add Cloudflare
pnpm --filter @workshop/app exec alchemy profile edit --add Infisical
pnpm run deploy -- --stage prod
```

Use `pnpm run deploy`, not `pnpm deploy`, which is a built-in pnpm command. Ongoing deploys also run from
`.github/workflows/deploy.yml` on pushes to `main` (or manual dispatch). After the workshop, run
`pnpm --filter @workshop/app exec alchemy destroy --stage prod` to tear down the Worker and D1 database.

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

Add a file to `apps/workshop/migrations/` named `NNNN_description.sql`, numbered after the last one. Separate multiple
statements with `;`. Never edit a migration that has been deployed; add a new one. D1 has no transactions, so don't use
`sql.withTransaction` in app code.
