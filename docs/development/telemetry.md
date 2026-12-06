# Telemetry

For developers and workshop attendees running the local Grafana stack, querying telemetry with `gcx`, or configuring a hosted OTLP backend.

Later workshop exercises inspect the app's traces, logs, and metrics in a local Grafana stack that `pnpm dev` starts for you. If you would rather not run containers, send telemetry to a [hosted OTLP backend](#hosted-otlp-backend) and view it there.

## Local Grafana stack

Under `pnpm dev`, `alchemy dev` starts one `grafana/otel-lgtm` container named `workshop-telemetry` (declared with `@alchemy.run/docker` in `apps/workshop/src/server/LocalTelemetry.ts`). The first run pulls the image. The app is usable while the pull happens and while Grafana starts.

- Grafana UI: http://localhost:3000 (anonymous admin, or `admin`/`admin`). The Workshop dashboard is the home dashboard and is also at http://localhost:3000/d/workshop. Provisioned dashboard files live in `telemetry/grafana/`.
- OTLP/HTTP endpoint: http://127.0.0.1:4318. The Worker exports there automatically, and the dev build of the browser app exports through the Worker's `/api/otlp` proxy once the stack answers.

Both ports are published on `127.0.0.1` only. Production never declares the container and binds no telemetry endpoint.

## Container runtime

Docker Desktop and OrbStack provide a `docker` command on `PATH`. Alchemy runs that binary directly, without a shell, so a shell alias such as `alias docker=podman` is not enough.

With Podman, either install `podman-docker` (or symlink `docker` to `podman` on your `PATH`), or set `DOCKER_BIN=podman` in your shell or `apps/workshop/.env`. On macOS and Windows, run `podman machine start` first.

## Lifecycle

The `workshop-telemetry` container keeps running after `pnpm dev` stops, like a local database, and the next `pnpm dev` reuses it (and starts it if it was stopped). Its data lives in the `workshop-telemetry-data` volume.

To stop the container, or to remove both the container and its stored data:

```sh
docker stop workshop-telemetry
docker rm -f workshop-telemetry && docker volume rm workshop-telemetry-data
```

`alchemy destroy` leaves both alone on purpose, so turning telemetry off never wipes its data.

## When `pnpm dev` skips the stack

`pnpm dev` skips starting the local stack, printing one line that says why, when any of these conditions hold:

- `TELEMETRY=off` (or `false` or `0`) is set in the shell or `apps/workshop/.env`.
- `OTEL_EXPORTER_OTLP_ENDPOINT` is set.
- No container runtime is on `PATH` or the runtime does not answer within 10 seconds.
- Port `3000` or `4318` is already taken by another process.

If it says telemetry is off because `docker container start workshop-telemetry` failed with `cannot stat` on a `telemetry/grafana` path, the container still mounts the dashboards of a checkout or worktree that has since been deleted. Remove the container and run `pnpm dev` again, which recreates it from your current checkout. The `workshop-telemetry-data` volume stays, so no data is lost:

```sh
docker rm workshop-telemetry
```

## Querying with `gcx`

[gcx](https://github.com/grafana/gcx) queries the local stack from the terminal. `nix develop` includes it; otherwise install it with `brew install gcx` or download a release binary.

Run `gcx` from the repository root so it reads `.gcx.yaml`, which configures the `lgtm-local` context:

```sh
gcx config check --context lgtm-local
gcx traces query '{ resource.service.name = "workshop" && span.http.response.status_code >= 500 }' --since 30m
gcx traces query '{ span.workshop.auth.result = "rejected" }' --since 30m
```

See [telemetry queries](../agents/telemetry.md) for span naming conventions, health checks, metrics details, and more queries.

## Hosted OTLP backend

To skip containers, set your backend's OTLP/HTTP base endpoint and auth headers in `apps/workshop/.env`. When `OTEL_EXPORTER_OTLP_ENDPOINT` is set, `pnpm dev` skips the local stack and exports there instead. The app appends `/v1/traces`, `/v1/logs`, and `/v1/metrics` to the endpoint and sends the same headers with each signal. `OTEL_EXPORTER_OTLP_HEADERS` is a comma-separated list of `key=value` pairs (values may be URL-encoded).

```sh
OTEL_EXPORTER_OTLP_ENDPOINT=https://api.honeycomb.io
OTEL_EXPORTER_OTLP_HEADERS=x-honeycomb-team=<api-key>
```

Backends with a free tier that accept all three signals over OTLP/HTTP with one endpoint and one header set:

| Backend                                                                                      | `OTEL_EXPORTER_OTLP_ENDPOINT`                                                          | `OTEL_EXPORTER_OTLP_HEADERS`                             | Signals               |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------- | --------------------- |
| [Grafana Cloud](https://grafana.com/docs/grafana-cloud/send-data/otlp/send-data-otlp/)       | `https://otlp-gateway-<region>.grafana.net/otlp`, from your stack's OpenTelemetry tile | The value the same tile generates (a `Basic` credential) | traces, logs, metrics |
| [Honeycomb](https://docs.honeycomb.io/send-data/opentelemetry/)                              | `https://api.honeycomb.io` (EU: `https://api.eu1.honeycomb.io`)                        | `x-honeycomb-team=<api-key>`                             | traces, logs, metrics |
| [New Relic](https://docs.newrelic.com/docs/opentelemetry/best-practices/opentelemetry-otlp/) | `https://otlp.nr-data.net` (EU: `https://otlp.eu01.nr-data.net`)                       | `api-key=<license-key>`                                  | traces, logs, metrics |

Axiom is not listed because it expects metrics in a separate dataset using a different header from traces and logs.

View telemetry in that platform's UI. The `gcx` queries above and in [telemetry queries](../agents/telemetry.md) only cover the local Grafana stack.
