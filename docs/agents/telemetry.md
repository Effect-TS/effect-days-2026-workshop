# Telemetry queries

The server exports as service `workshop`, the dev browser build as `workshop-web`. `pnpm dev` sends their telemetry to
a local Grafana stack, `grafana/otel-lgtm` in container `workshop-telemetry` (README "Telemetry"). Query it with `gcx`
as below.

If `apps/workshop/.env` sets `OTEL_EXPORTER_OTLP_ENDPOINT`, the stack isn't started and telemetry goes to that hosted
backend instead; query it with that platform's own tools. The `pnpm dev` output says, in one line, when the stack is
skipped and why.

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
