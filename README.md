# Effect Days 2026 Workshop

![Effect Days 2026: Agent-Ready Effect workshop banner](docs/assets/workshop-banner.svg)

Live audience polling app and teaching material for the Effect Days 2026 "Agent-Ready Effect" afternoon workshop. It is a full-stack Effect application deployed to Cloudflare Workers and Durable Objects. Use this repository if you are attending the workshop or maintaining the app and slide deck.

## Quick start

You need Node 24.11 or later and `pnpm` (or `nix develop` with Nix). For local telemetry, you also need a running container runtime, though the app runs without one. See [running locally](docs/development/running-locally.md) and [telemetry](docs/development/telemetry.md) for environment and runtime setup.

```sh
pnpm install
pnpm dev
```

`pnpm dev` builds the frontend, starts the Worker and Durable Object locally in `workerd` (no Cloudflare account needed), and opens local telemetry if a container runtime is available.

- App: http://localhost:1337
- Dashboard: http://localhost:1337/dashboard
- Participant join page: http://localhost:1337/join?code=effect-days-2026

The Durable Object starts empty. With `pnpm dev` running, run `pnpm seed` in a second terminal to add a sample Presentation with Polls and made-up Participants.

Run `pnpm check` and `pnpm test` to verify formatting, linting, types, and the test suite. See [running locally](docs/development/running-locally.md) for environment variables, reloading behavior, local auth, and seeding options, and [testing and checks](docs/development/testing-and-checks.md) for test and check commands.

## Repository map

| Path                     | Contents                                                                      |
| ------------------------ | ----------------------------------------------------------------------------- |
| `apps/workshop/`         | Full-stack polling app (Worker, Durable Object, Effect UI frontend, tests)    |
| `apps/slides/`           | Slidev deck for the workshop                                                  |
| `packages/domain/`       | Shared domain models and `HttpApi` definition (`@workshop/domain`)            |
| `packages/slidev-addon/` | Slidev addon (`@workshop/slidev-addon`) that embeds live Polls in slides      |
| `docs/`                  | Development guides, architecture notes, agent guides, and workshop material   |
| `.repos/`                | Read-only `git subtree` copies of Effect and Alchemy matching the workspace   |
| `telemetry/`             | Provisioned Grafana dashboard and datasource config for local telemetry       |
| `scripts/`               | Workspace utility scripts (`stack-chains.mjs` for Effect UI chain formatting) |

See [architecture overview](docs/architecture/overview.md) for how the packages, Worker, Durable Object, frontend, and tests fit together.

## Documentation

Coding agents start at [AGENTS.md](AGENTS.md). Humans can browse the guides below or open the full [documentation index](docs/README.md).

| Guide                                                        | Covers                                                                           |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| [Running locally](docs/development/running-locally.md)       | `pnpm dev`, local auth, Join Code, `pnpm seed`, reloads, Effect UI devtools      |
| [Testing and checks](docs/development/testing-and-checks.md) | `pnpm test`, `pnpm check`, formatting, linting, typechecking, `TestApp`          |
| [Telemetry](docs/development/telemetry.md)                   | Local Grafana stack, container runtimes, `gcx`, hosted OTLP backends             |
| [Deploying](docs/development/deploying.md)                   | Cloudflare `--stage prod`, Cloudflare Access, Infisical secrets, CI, teardown    |
| [Migrations](docs/development/migrations.md)                 | SQLite schema files and bumping `WORKSHOP_OBJECT_NAME` during rapid development  |
| [Vendored source](docs/development/vendored-source.md)       | Keeping `.repos/effect` and `.repos/alchemy-effect` in sync with workspace bumps |
| [Architecture overview](docs/architecture/overview.md)       | Packages, Worker, Durable Object, storage, live updates, slides                  |
| [Web app structure](docs/architecture/web-app.md)            | Frontend folders, aliases, splitting by role, colocated tests                    |
| [Workshop material](docs/workshops/README.md)                | Session plans, exercises, lectures, and workshop branches                        |
| [Documentation index](docs/README.md)                        | Complete map of every document in `docs/`                                        |
