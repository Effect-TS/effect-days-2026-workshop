# Telemetry

For developers and workshop attendees running the local Grafana stack, querying telemetry with `gcx`, or configuring a hosted OTLP backend.

Later workshop exercises inspect the app's traces, logs, and metrics in a local Grafana stack that `pnpm dev` starts for you. If you'd rather not run containers, send telemetry to a [hosted OTLP backend](#hosted-otlp-backend) and view it there.

## Local Grafana stack

Under `pnpm dev`, `alchemy dev` starts one `grafana/otel-lgtm` container named `workshop-telemetry`. `apps/workshop/src/server/LocalTelemetry.ts` declares it with `@alchemy.run/docker`. The first run pulls the image, and you can use the app while the pull finishes and Grafana starts.

- Grafana UI: http://localhost:3000, signed in as an anonymous admin or with `admin`/`admin`. The Workshop dashboard opens as the home dashboard and is also available at http://localhost:3000/d/workshop. Its provisioned files live in `telemetry/grafana/`.
- OTLP/HTTP endpoint: http://127.0.0.1:4318. The Worker exports there on its own, and the dev browser build exports through the Worker's `/api/otlp` proxy once the stack answers.

The container publishes both ports on `127.0.0.1` only. Production never declares the container. `apps/workshop/src/server/Worker.ts` still merges `OtlpConfig.envBindings`, so production exports nothing only because `OTEL_EXPORTER_OTLP_ENDPOINT` is unset there.

## Container runtime

Docker Desktop and OrbStack provide a `docker` command on `PATH`. Alchemy runs that binary directly without a shell, so a shell alias like `alias docker=podman` won't work.

With Podman, install `podman-docker`, symlink `docker` to `podman` on your `PATH`, or set `DOCKER_BIN=podman` in your shell or `apps/workshop/.env`. On macOS and Windows, run `podman machine start` first.

## Lifecycle

Like a local database, the `workshop-telemetry` container keeps running after `pnpm dev` stops. The next `pnpm dev` reuses it, or starts it back up if it's stopped. Its data lives in the `workshop-telemetry-data` volume.

To stop the container, or to remove both the container and its stored data:

```sh
docker stop workshop-telemetry
docker rm -f workshop-telemetry && docker volume rm workshop-telemetry-data
```

`alchemy destroy` leaves both alone on purpose, so turning telemetry off never wipes its data.

## When `pnpm dev` skips the stack

`pnpm dev` skips the local stack and prints a one-line reason if any of these apply:

- You set `TELEMETRY=off`, or use `false` or `0`, in your shell or `apps/workshop/.env`.
- `OTEL_EXPORTER_OTLP_ENDPOINT` is set.
- No container runtime is on `PATH`, or the runtime fails to answer within 10 seconds.
- Another process already uses port `3000` or `4318`.

If that message says `docker container start workshop-telemetry` failed with `cannot stat` on a `telemetry/grafana` path, the container still points at dashboards from a deleted checkout or worktree. Remove the container and run `pnpm dev` again so it recreates the container from your current checkout. The `workshop-telemetry-data` volume stays intact, so you keep your data:

```sh
docker rm workshop-telemetry
```

## Querying with `gcx`

[gcx](https://github.com/grafana/gcx) queries the local stack from the terminal. `nix develop` includes it. Otherwise, install it with `brew install gcx` or download a release binary.

Run `gcx` from the repository root so it reads `.gcx.yaml`, which configures the `lgtm-local` context:

```sh
gcx config check --context lgtm-local
gcx traces query '{ resource.service.name = "workshop" && span.http.response.status_code >= 500 }' --since 30m
gcx traces query '{ span.workshop.auth.result = "rejected" }' --since 30m
```

See [telemetry queries](../agents/telemetry.md) for span naming conventions, health checks, metrics details, and more queries.

## Hosted OTLP backend

To skip containers, set your backend's OTLP/HTTP base endpoint and auth headers in `apps/workshop/.env`. Once `OTEL_EXPORTER_OTLP_ENDPOINT` is set, `pnpm dev` skips the local stack and exports there instead. The app appends `/v1/traces`, `/v1/logs`, and `/v1/metrics` to that endpoint and sends the same headers with each signal. `OTEL_EXPORTER_OTLP_HEADERS` takes a comma-separated list of `key=value` pairs, and values may be URL-encoded.

```sh
OTEL_EXPORTER_OTLP_ENDPOINT=https://api.honeycomb.io
OTEL_EXPORTER_OTLP_HEADERS=x-honeycomb-team=<api-key>
```

These backends have a free tier and accept all three signals over OTLP/HTTP using one endpoint and one header set:

| Backend                                                                                      | `OTEL_EXPORTER_OTLP_ENDPOINT`                                                          | `OTEL_EXPORTER_OTLP_HEADERS`                   | Signals               |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------- | --------------------- |
| [Grafana Cloud](https://grafana.com/docs/grafana-cloud/send-data/otlp/send-data-otlp/)       | `https://otlp-gateway-<region>.grafana.net/otlp`, from your stack's OpenTelemetry tile | The `Basic` credential the same tile generates | traces, logs, metrics |
| [Honeycomb](https://docs.honeycomb.io/send-data/opentelemetry/)                              | `https://api.honeycomb.io`, or `https://api.eu1.honeycomb.io` in the EU                | `x-honeycomb-team=<api-key>`                   | traces, logs, metrics |
| [New Relic](https://docs.newrelic.com/docs/opentelemetry/best-practices/opentelemetry-otlp/) | `https://otlp.nr-data.net`, or `https://otlp.eu01.nr-data.net` in the EU               | `api-key=<license-key>`                        | traces, logs, metrics |

This table leaves out Axiom because it expects metrics in a separate dataset with a different header from traces and logs.

Use your backend's UI to view telemetry. The `gcx` queries above and in [telemetry queries](../agents/telemetry.md) only cover the local Grafana stack.
