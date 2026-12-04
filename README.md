# Effect Days 2026 Workshop

Live audience polling for the Effect Days 2026 workshop.

It is a full-stack Effect app in `apps/workshop` with shared domain models in `packages/domain`:

- `packages/domain/`: the shared domain models and `HttpApi` definition (`@workshop/domain`), used by the server, the browser, and the tests.
- `apps/workshop/src/server/`: the Workshop room service, the API handlers, the stateless Worker that hosts the HTTP
  API (live updates included, as Server-Sent Events), and the SQLite-backed Durable Object that holds the Workshop's
  state and fans out live updates, called from the Worker over Durable Object RPC.
- `apps/workshop/src/web/`: the frontend, built with Effect UI and Vite, served by the Worker as static assets.
- `apps/workshop/alchemy.run.ts`: the infrastructure (Worker and Durable Object), defined with Alchemy.

The Workshop room service and its repositories only depend on Effect's `SqlClient`, so the same code runs on Durable
Object SQLite (`@effect/sql-sqlite-do`) and on Node SQLite in the tests.

## Requirements

Node 24.11 or later, and pnpm. With Nix, `nix develop` gives you both; with [direnv](https://direnv.net), run `direnv allow` once and the repo's `.envrc` loads the shell for you.

For telemetry, a running container runtime (Docker Desktop, OrbStack, Podman or similar) with a `docker` command on your
`PATH`, or `DOCKER_BIN=podman` set. Without one the app still runs; see [Telemetry](#telemetry).

```sh
pnpm install
```

## Run locally

```sh
pnpm dev
```

This builds the frontend and starts `alchemy dev`, which runs the Worker and the Durable Object on your machine in
workerd, with local Durable Object SQLite storage, at http://localhost:1337. The Dashboard is at http://localhost:1337/dashboard. It needs
no Cloudflare account. Local data lives in `apps/workshop/.alchemy/`; delete that folder to start from an empty
Workshop.

Local dev has no Cloudflare Access in front of it, so Facilitators are identified by a stand-in that trusts the
`x-stand-in-facilitator-email` header, which the Dashboard always sends. Only `alchemy dev` turns the stand-in on
(through `ALCHEMY_DEV`); deployed, the header is ignored.

Participants join at http://localhost:1337/join?code=effect-days-2026. Locally the starting Join Code defaults to
`effect-days-2026` and the Participant cookie key to a dev value; set `JOIN_CODE` and `PARTICIPANT_COOKIE_KEY` in
`.env` to change them, and in Infisical before deploying.

`JOIN_CODE` is only the starting Join Code: the Durable Object stores it the first time it starts, and from then on
Facilitators change it from the Dashboard (the pencil beside the Join Code). Changing it signs every Participant out,
so they must scan the new QR code to join again; their Responses stay. Changing `JOIN_CODE` later has no effect.

The Worker reloads when server code changes. After changing frontend code, stop and run `pnpm dev` again.

The Durable Object starts empty. With `pnpm dev` running, `pnpm seed` (in another terminal) adds a Presentation of
multiple choice and Word Cloud Polls, two with hidden results and two unanswered, plus 47 made-up Participants who
answer the rest. It prints links to the Dashboard, the presenter screen and the join page. Running it again replaces
the seeded Presentation. Set `WORKSHOP_URL` to seed an app on another address.

## Deploy to Cloudflare

Production (`--stage prod`) stores Alchemy state on Cloudflare (`Cloudflare.state()`), loads secrets from Infisical
(`effect-days-2026-workshop-x6rz` / `prod`), and attaches the custom domain `workshop.effect.website`.

It also puts Cloudflare Access in front of `/dashboard` (which includes the Presenter View) and `/api/facilitator`,
with an email one-time PIN login and 24-hour sessions (`apps/workshop/src/server/FacilitatorAccess.ts`). Everything
else stays public. The Worker verifies the Access JWT on Facilitator requests. Infisical needs:

- `FACILITATOR_EMAILS`: the two Facilitators' addresses, comma separated.
- `CLOUDFLARE_ACCESS_TEAM_DOMAIN`: the Zero Trust team domain, e.g. `<team>.cloudflareaccess.com`.

The application audience is taken from the Access application Alchemy creates. The Cloudflare API token needs Access
edit permissions (applications and policies, identity providers) on top of Workers.

For the first manual deploy, configure both Alchemy profiles and run:

```sh
pnpm --filter @workshop/app exec alchemy profile edit --add Cloudflare
pnpm --filter @workshop/app exec alchemy profile edit --add Infisical
pnpm run deploy -- --stage prod
```

Use `pnpm run deploy`, not `pnpm deploy`, which is a built-in pnpm command. Ongoing deploys also run from
`.github/workflows/deploy.yml` on pushes to `main` (or manual dispatch). CI can't answer Alchemy's approval prompt, so
it passes `--yes` and applies the whole plan, deletions included: check `alchemy plan --stage prod` before merging a
change that removes resources. After the workshop, run
`pnpm --filter @workshop/app exec alchemy destroy --stage prod` to tear down the Worker and the Durable Object.

## Telemetry

Later exercises look at the app's traces, logs and metrics in a local Grafana stack that `pnpm dev` starts for you. If
you'd rather not run containers, send telemetry to a [hosted OTLP backend](#hosted-otlp-backend) and view it there.

### Local Grafana stack

Under `pnpm dev`, `alchemy dev` starts one `grafana/otel-lgtm` container named `workshop-telemetry`
(`apps/workshop/src/server/LocalTelemetry.ts`), declared with `@alchemy.run/docker`. The first run pulls the image; the
app is usable while that happens and while Grafana starts.

- Grafana: http://localhost:3000 (anonymous admin, or admin/admin). The Workshop dashboard is the home dashboard and is
  at http://localhost:3000/d/workshop.
- OTLP/HTTP: http://127.0.0.1:4318. The Worker exports there automatically, and the dev build of the browser app exports
  through the Worker's `/api/otlp` proxy once the stack answers.

Both ports are published on 127.0.0.1 only. Production never declares the container and binds no telemetry endpoint.

#### Container runtime

Docker Desktop and OrbStack provide a `docker` command. Alchemy runs that command directly, without a shell, so a shell
alias such as `alias docker=podman` is not enough. With Podman, either install `podman-docker` (or symlink `docker` to
`podman` on your `PATH`), or set `DOCKER_BIN=podman` in your shell or `apps/workshop/.env`. On macOS and Windows, run
`podman machine start` first.

#### Lifecycle

The container keeps running after `pnpm dev` stops, like a local database, and the next `pnpm dev` reuses it (and starts
it if it was stopped). Its data lives in the `workshop-telemetry-data` volume. To stop it, or to remove it and its data:

```sh
docker stop workshop-telemetry
docker rm -f workshop-telemetry && docker volume rm workshop-telemetry-data
```

`alchemy destroy` leaves both alone on purpose, so turning telemetry off never wipes its data.

`pnpm dev` skips the stack, printing one line that says why, when `TELEMETRY=off` is set (in the shell or
`apps/workshop/.env`), when `OTEL_EXPORTER_OTLP_ENDPOINT` is set, when there is no container runtime or it doesn't
answer, or when port 3000 or 4318 is taken by another process.

#### Querying with gcx

[gcx](https://github.com/grafana/gcx) queries the stack from the terminal. `nix develop` includes it; otherwise
`brew install gcx` or a release binary. Run it from the repository root, where `.gcx.yaml` configures the `lgtm-local`
context:

```sh
gcx config check --context lgtm-local
gcx traces query '{ resource.service.name = "workshop" && span.http.response.status_code >= 500 }' --since 30m
gcx traces query '{ span.workshop.auth.result = "rejected" }' --since 30m
```

`docs/agents/telemetry.md` has more queries.

### Hosted OTLP backend

To skip the container, set the backend's OTLP/HTTP base endpoint and auth headers in `apps/workshop/.env`. With
`OTEL_EXPORTER_OTLP_ENDPOINT` set, `pnpm dev` doesn't start the local stack and exports there instead. The app appends
`/v1/traces`, `/v1/logs` and `/v1/metrics` to the endpoint and sends the same headers with each signal.
`OTEL_EXPORTER_OTLP_HEADERS` is a comma-separated list of `key=value` pairs (values may be URL-encoded).

```sh
OTEL_EXPORTER_OTLP_ENDPOINT=https://api.honeycomb.io
OTEL_EXPORTER_OTLP_HEADERS=x-honeycomb-team=<api-key>
```

Backends with a free tier that take all three signals over OTLP/HTTP with one endpoint and one header set:

| Backend                                                                                      | `OTEL_EXPORTER_OTLP_ENDPOINT`                                                          | `OTEL_EXPORTER_OTLP_HEADERS`                             | Signals               |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------- | --------------------- |
| [Grafana Cloud](https://grafana.com/docs/grafana-cloud/send-data/otlp/send-data-otlp/)       | `https://otlp-gateway-<region>.grafana.net/otlp`, from your stack's OpenTelemetry tile | The value the same tile generates (a `Basic` credential) | traces, logs, metrics |
| [Honeycomb](https://docs.honeycomb.io/send-data/opentelemetry/)                              | `https://api.honeycomb.io` (EU: `https://api.eu1.honeycomb.io`)                        | `x-honeycomb-team=<api-key>`                             | traces, logs, metrics |
| [New Relic](https://docs.newrelic.com/docs/opentelemetry/best-practices/opentelemetry-otlp/) | `https://otlp.nr-data.net` (EU: `https://otlp.eu01.nr-data.net`)                       | `api-key=<license-key>`                                  | traces, logs, metrics |

Axiom isn't listed: it wants metrics in a separate dataset, named by a different header from traces and logs.

View the telemetry in that platform's UI; the `gcx` queries above and in `docs/agents/telemetry.md` only cover the local
stack.

## Test

```sh
pnpm test
```

Tests run the real API Layer in-process on Node, with the Workshop room service on a fresh in-memory SQLite database per
test, and call it through typed `HttpApi` clients. `apps/workshop/test/TestApp.ts` is that harness.

## Check

```sh
pnpm check
```

Formats, lints and type-checks the whole workspace.

## Migrations

The schema lives in `apps/workshop/src/server/migrations/`, one file per concern, and is applied by `effect/sql/Migrator`
each time the Durable Object starts. During rapid development, change the file that owns a table rather than adding a
migration, then bump the version in `WORKSHOP_OBJECT_NAME` (`WorkshopObject.ts`) so the next deploy starts an empty
Durable Object. That drops all existing data.

## Vendored source

`.repos/` holds read-only `git subtree` copies of Effect and Alchemy so coding agents can read the real source, tests and
examples for the versions this repo installs. When you bump `effect` or `alchemy` in `pnpm-workspace.yaml`, pull the
matching release (`effect@<version>` for Effect, `v<version>` for Alchemy) from a clean working tree:

```sh
git subtree pull --prefix=.repos/effect https://github.com/Effect-TS/effect.git effect@<version> --squash
git subtree pull --prefix=.repos/alchemy-effect https://github.com/alchemy-run/alchemy-effect.git v<version> --squash
```
