# Telemetry queries

The server exports telemetry as service `workshop`, and the dev browser build exports as `workshop-web`. `pnpm dev` sends both to a local Grafana stack running `grafana/otel-lgtm` in the `workshop-telemetry` container. See [setup](../development/telemetry.md) for container details, and use the `gcx` commands below to query it.

If `apps/workshop/.env` sets `OTEL_EXPORTER_OTLP_ENDPOINT`, `pnpm dev` skips the local stack and sends telemetry to that hosted backend instead. Query it with that platform's own tools. When `pnpm dev` skips the local stack, it prints a one-line message explaining why.

## Span names

Use these conventions when adding a span so a TraceQL `name` filter matches every span of the same kind:

| Where                      | Name                                                         | Examples                                                        |
| -------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------- |
| Server operation           | `Owner.operation`                                            | `WorkshopRoom.respond`, `LiveUpdates.flush`, `Auth.participant` |
| HTTP on server and browser | `METHOD /route/:template`                                    | `PUT /api/participant/polls/:pollId/response`                   |
| Browser Query or Command   | `web.Name`, matching the key Effect UI uses as the span name | `web.LiveResults`, `web.Respond`                                |
| Other browser operation    | `web.Owner.operation`                                        | `web.LiveStream.connect`                                        |

`apps/workshop/src/server/HttpTracing.ts` names server spans from the API's route templates, so ids never end up in span names. Any path the API doesn't serve uses the HTTP method alone, such as `GET`. Put a Command's details on its own span with `annotated` from `apps/workshop/src/web/services/Spans.ts` instead of opening a nested span inside it. Effect SQL creates `sqlite`, `BEGIN`, `COMMIT`, and `sql.transaction` spans and keeps those names. The `/api/otlp` relay isn't traced.

## Grafana stack

Run `gcx` from the repository root so it reads `.gcx.yaml`, which configures the `lgtm-local` context and the `prometheus`, `loki`, and `tempo` datasources.

### Check the stack is up

```sh
docker ps --filter name=workshop-telemetry --format '{{.Status}}'
gcx config check --context lgtm-local
gcx datasources list
curl -s http://localhost:1337/api/otlp/status   # {"accepting":true} when the Worker can export
```

### Faults

Typed failures like a refused join or a closed Poll return a 4xx response, while faults become defects and return a 500. To find faults, query server spans with a 5xx status and open the trace to see which span failed. Inner spans still show `status = error` for typed failures, because Effect records every failure.

```sh
gcx traces query '{ resource.service.name = "workshop" && span.http.response.status_code >= 500 }' --since 30m
```

### Auth failures

```sh
gcx traces query '{ span.workshop.auth.result = "rejected" }' --since 30m
```

### Metrics

Counters are cumulative per isolate, tagged with the `isolate` label, and pushed again on every event. Because there is no zero sample, `increase()` misses an isolate's first increment. Metric names include `workshop_joins_total`, `workshop_auth_failures_total`, `workshop_poll_transitions_total`, `workshop_responses_total`, `workshop_live_streams`, and `workshop_live_broadcast_duration_*`.
