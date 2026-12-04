# Telemetry queries

The server exports as service `workshop`, the dev browser build as `workshop-web`. `pnpm dev` sends their telemetry to
a local Grafana stack, `grafana/otel-lgtm` in container `workshop-telemetry` ([setup](../development/telemetry.md)). Query it with `gcx`
as below.

If `apps/workshop/.env` sets `OTEL_EXPORTER_OTLP_ENDPOINT`, the stack isn't started and telemetry goes to that hosted
backend instead; query it with that platform's own tools. The `pnpm dev` output says, in one line, when the stack is
skipped and why.

## Span names

Follow these when adding a span, so a TraceQL `name` filter finds every span of one kind:

| Where                          | Name                                                       | Examples                                                        |
| ------------------------------ | ---------------------------------------------------------- | --------------------------------------------------------------- |
| Server operation               | `Owner.operation`                                          | `WorkshopRoom.respond`, `LiveUpdates.flush`, `Auth.participant` |
| HTTP, server and browser alike | `METHOD /route/:template`                                  | `PUT /api/participant/polls/:pollId/response`                   |
| Browser Query or Command       | `web.Name`: its key, which Effect UI uses as the span name | `web.LiveResults`, `web.Respond`                                |
| Other browser operation        | `web.Owner.operation`                                      | `web.LiveStream.connect`                                        |

Server spans are named in `src/server/HttpTracing.ts` from the API's route templates, so no id ends up in a name. A
path the API doesn't serve keeps the method alone (`GET`). Put a Command's details on its own span with `annotated`
instead of opening a span inside it. `sqlite`, `BEGIN`, `COMMIT` and `sql.transaction` come from Effect SQL and keep
its names. The `/api/otlp` relay isn't traced.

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
