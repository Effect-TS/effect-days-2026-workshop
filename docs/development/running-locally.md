# Running locally

For developers and workshop attendees running the polling app on their own machine.

## Requirements

You need Node 24 or later and `pnpm`. If you use Nix, `nix develop` provides both along with `gcx`. With [direnv](https://direnv.net), run `direnv allow` once and `.envrc` loads the flake shell on its own.

Local telemetry also needs a running container runtime. The app still runs without one. See [telemetry](./telemetry.md#container-runtime) for Docker, OrbStack, and Podman setup.

Install workspace dependencies from the repository root:

```sh
pnpm install
```

## Starting the app

```sh
pnpm dev
```

`pnpm dev` builds the frontend in development mode, runs `alchemy dev`, and starts the Effect UI devtools. From there, `alchemy dev` runs the Worker and Durable Object locally in `workerd`, backed by Durable Object SQLite storage. You don't need a Cloudflare account.

Local URLs:

- App: http://localhost:1337
- Dashboard: http://localhost:1337/dashboard
- Participant join page: http://localhost:1337/join?code=effect-days-2026

Local Durable Object state lives in `apps/workshop/.alchemy/`. Delete that folder to start from an empty Workshop.

To start the workshop slide deck instead, run `pnpm dev:slides`. See [apps/slides/README.md](../../apps/slides/README.md).

## Reloads

The Worker reloads on its own when server code changes. After changing frontend code, stop `pnpm dev` and start it again so Vite rebuilds the static bundle.

## Local Facilitator auth

Local development has no Cloudflare Access in front of it. Instead, a stand-in identity layer trusts the `x-stand-in-facilitator-email` header, which the Dashboard sends on every request.

Only `alchemy dev` turns this stand-in on, through `ALCHEMY_DEV`. A deployed Worker ignores the header and verifies Cloudflare Access JWTs instead. See [deploying](./deploying.md).

## Join Code and environment variables

Locally, `JOIN_CODE` defaults to `effect-days-2026` and `PARTICIPANT_COOKIE_KEY` defaults to `dev-participant-cookie-key`. Override either one in `apps/workshop/.env` for local runs, and set both in Infisical before deploying.

`JOIN_CODE` only sets the starting Join Code. The Durable Object saves that value on its first start, and changing `JOIN_CODE` later has no effect. From then on, Facilitators update it in the Dashboard with the pencil button beside the Join Code. Changing the code signs every Participant out, so they have to scan the new QR code to join again. Their Responses stay.

## Seeding sample data

The Durable Object starts empty. While `pnpm dev` is up, seed it from a second terminal:

```sh
pnpm seed
```

The script adds a Presentation of six multiple-choice and Word Cloud Polls, including two with hidden results and two left unanswered. It also creates 47 made-up Participants who answer the four answered Polls, including the two with hidden results, and leave the other two empty. It prints links to the Dashboard, the presenter screen, and the join page.

Running `pnpm seed` again replaces the seeded Presentation, while the made-up Participants stay. Remove them on the Participants page if they get in the way. To target an app running at another address, set `WORKSHOP_URL`:

```sh
WORKSHOP_URL=http://localhost:1337 pnpm seed
```

## Devtools and telemetry

`pnpm dev` starts `effect-ui-devtools`, which exposes the `effect-ui` MCP server so you can inspect the running web app's message log. See [debugging the running web app](../agents/effect-guidance.md#debugging-the-running-web-app) for the endpoint and setup.

When a container runtime is available, `pnpm dev` also starts a local Grafana stack for traces, logs, and metrics. See [telemetry](./telemetry.md) for Grafana URLs, `gcx` setup, and hosted OTLP backends.
