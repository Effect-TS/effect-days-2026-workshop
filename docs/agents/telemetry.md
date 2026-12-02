# Telemetry queries

`pnpm dev` starts the local Grafana stack (`grafana/otel-lgtm`, container `workshop-telemetry`). The server exports as
service `workshop`, the dev browser build as `workshop-web`. Run `gcx` from the repository root so it reads `.gcx.yaml`
(context `lgtm-local`, datasources `prometheus`, `loki`, `tempo`).

## Check the stack is up

```sh
docker ps --filter name=workshop-telemetry --format '{{.Status}}'
gcx config check --context lgtm-local
gcx datasources list
curl -s http://localhost:1337/api/otlp/status   # {"accepting":true} when the Worker can export
```

## Failed traces, excluding expected outcomes

Expected failures carry `workshop.outcome` (the error tag). Browser HTTP client spans for 4xx responses carry no
`workshop.outcome`, so they show up here too.

```sh
gcx traces query '{ resource.service.name = "workshop" && status = error && span.workshop.outcome = nil }' --since 30m
```

## Auth failures

```sh
gcx traces query '{ span.workshop.auth.result = "rejected" }' --since 30m
```

## Metrics

Counters are cumulative per isolate (label `isolate`) and re-pushed with every event. There is no zero sample, so
`increase()` misses an isolate's first increment. Metric names include `workshop_joins_total`,
`workshop_auth_failures_total`, `workshop_poll_transitions_total`, `workshop_responses_total`,
`workshop_live_sockets` and `workshop_live_broadcast_duration_*`.
