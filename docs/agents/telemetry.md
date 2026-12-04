# Telemetry queries

The server exports as service `workshop`, the dev browser build as `workshop-web`. `pnpm dev` sends their telemetry to
one of two local backends (README "Telemetry"):

- **Grafana stack** (the default when Docker is available): `grafana/otel-lgtm`, container `workshop-telemetry`. Query
  it with `gcx`; see [Grafana stack](#grafana-stack) below.
- **motel** (no Docker): used when `apps/workshop/.env` sets `OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:27686`. It
  stores traces and logs, not metrics. See [motel](#motel) below.

## Which backend is running

```sh
grep OTEL_EXPORTER_OTLP_ENDPOINT apps/workshop/.env           # motel's URL means motel
curl -s http://127.0.0.1:27686/api/health                     # motel answers
docker ps --filter name=workshop-telemetry --format '{{.Status}}'  # Grafana stack is up
```

The `pnpm dev` output also says, in one line, when the Grafana stack is skipped and why.

## Grafana stack

Run `gcx` from the repository root so it reads `.gcx.yaml` (context `lgtm-local`, datasources `prometheus`, `loki`,
`tempo`).

### Check the stack is up

```sh
docker ps --filter name=workshop-telemetry --format '{{.Status}}'
gcx config check --context lgtm-local
gcx datasources list
curl -s http://localhost:1337/api/otlp/status   # {"accepting":true} when the Worker can export
```

### Faults

Every typed failure (a refused join, a closed Poll) is answered with a 4xx, and every fault becomes a defect and a 500.
So the server spans that answered 5xx are the faults; open the trace to see which span failed. Spans inside a trace
still show `status = error` for typed failures, as Effect records every failure.

```sh
gcx traces query '{ resource.service.name = "workshop" && span.http.response.status_code >= 500 }' --since 30m
```

### Auth failures

```sh
gcx traces query '{ span.workshop.auth.result = "rejected" }' --since 30m
```

### Metrics

Counters are cumulative per isolate (label `isolate`) and re-pushed with every event. There is no zero sample, so
`increase()` misses an isolate's first increment. Metric names include `workshop_joins_total`,
`workshop_auth_failures_total`, `workshop_poll_transitions_total`, `workshop_responses_total`,
`workshop_live_streams` and `workshop_live_broadcast_duration_*`.

## motel

motel serves an HTTP API on http://127.0.0.1:27686 (OpenAPI spec at `/openapi.json`). If the `motel-debug` skill is
installed, follow it.

```sh
curl -s http://127.0.0.1:27686/api/services                       # services reporting telemetry
curl -s 'http://127.0.0.1:27686/api/traces?service=workshop'      # recent traces, newest first
curl -s http://127.0.0.1:27686/api/traces/<trace-id>              # one trace's span tree
curl -s 'http://127.0.0.1:27686/api/logs?service=workshop'        # recent logs
```

Each trace summary has `rootOperationName` (the HTTP method, e.g. `POST`; the route is the root span's `http.route` attribute) and `errorCount`; the same 4xx/5xx rule
as under [Faults](#faults) applies. There are no metrics in motel.
