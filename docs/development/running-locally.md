# Running locally

For developers and workshop attendees running the polling app on their own machine.

## Requirements

You need Node 24.11 or later and `pnpm`. With Nix, `nix develop` gives you both plus `gcx`. With [direnv](https://direnv.net), run `direnv allow` once and `.envrc` loads the flake shell automatically.

For local telemetry, you also need a running container runtime. Without one, the app still runs; see [telemetry](./telemetry.md#container-runtime) for Docker, OrbStack, and Podman setup.

Install workspace dependencies from the repository root:

```sh
pnpm install
```

## Starting the app

```sh
pnpm dev
```

`pnpm dev` builds the frontend in development mode, runs `alchemy dev`, and starts the Effect UI devtools. `alchemy dev` runs the Worker and the Durable Object locally in `workerd` with local Durable Object SQLite storage. It needs no Cloudflare account.

Local URLs:

- App: http://localhost:1337
- Dashboard: http://localhost:1337/dashboard
- Participant join page: http://localhost:1337/join?code=effect-days-2026

Local Durable Object state lives in `apps/workshop/.alchemy/`. Delete that folder to start from an empty Workshop.

To run the workshop slide deck instead, run `pnpm dev:slides`. See [apps/slides/README.md](../../apps/slides/README.md).

## Reloads

The Worker reloads automatically when server code changes. After changing frontend code, stop `pnpm dev` and start it again so Vite rebuilds the static bundle.

## Local Facilitator auth

Local development has no Cloudflare Access in front of it. Instead, a stand-in identity layer trusts the `x-stand-in-facilitator-email` header, which the Dashboard always sends.

Only `alchemy dev` turns the stand-in on (through `ALCHEMY_DEV`). In a deployed Worker, that header is ignored and Cloudflare Access JWT verification runs instead. See [deploying](./deploying.md).

## Join Code and environment variables

Locally, `JOIN_CODE` defaults to `effect-days-2026` and `PARTICIPANT_COOKIE_KEY` defaults to `dev-participant-cookie-key`. Set `JOIN_CODE` and `PARTICIPANT_COOKIE_KEY` in `apps/workshop/.env` to override them locally, and configure them in Infisical before deploying.

`JOIN_CODE` is only the starting Join Code. The Durable Object stores it the first time it starts. After that, Facilitators change it from the Dashboard using the pencil button beside the Join Code. Changing it signs every Participant out, so they must scan the new QR code to join again, while their Responses stay. Changing `JOIN_CODE` later has no effect.

## Seeding sample data

The Durable Object starts empty. With `pnpm dev` running, run `pnpm seed` in another terminal:

```sh
pnpm seed
```

The script adds a Presentation of multiple-choice and Word Cloud Polls (two with hidden results and two unanswered) plus 47 made-up Participants who answer the rest. It prints links to the Dashboard, the presenter screen, and the join page.

Running `pnpm seed` again replaces the seeded Presentation. The made-up Participants stay; remove them on the Participants page if they get in the way. Set `WORKSHOP_URL` to seed an app running at another address:

```sh
WORKSHOP_URL=http://localhost:1337 pnpm seed
```

## Devtools and telemetry

`pnpm dev` starts `effect-ui-devtools`, serving the `effect-ui` MCP server for inspecting the running web app's message log. See [debugging the running web app](../agents/effect-guidance.md#debugging-the-running-web-app) for the endpoint and setup.

`pnpm dev` also starts a local Grafana stack for traces, logs, and metrics when a container runtime is available. See [telemetry](./telemetry.md) for Grafana URLs, `gcx` setup, and hosted OTLP backends.
