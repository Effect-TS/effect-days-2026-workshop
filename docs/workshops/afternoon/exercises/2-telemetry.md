# Exercise 2: Catch it at runtime

## What you'll do

You will instrument `PollTimer` with a detached root trace and metrics, then verify those metrics in-process with no backend. After that, you will run the app against a telemetry stack and let your coding agent diagnose a duplicate webhook delivery and a vanished timer run.

Your metrics check two rules across every Timed Poll:

- Every Timed Poll that starts either closes or fails: `started = closed + failed`.
- Every closed Poll is delivered once: `delivered = closed`.

You have 20 minutes: 10 minutes to build with your coding agent, 5 minutes to compare with the people next to you, and the last 5 minutes to discuss as a room.

## Before you start

You need a telemetry backend your agent can query:

- **Local Grafana stack (default).** A running container runtime with `docker` on your `PATH`, or `DOCKER_BIN=podman` set in your shell or `apps/workshop/.env`. A shell alias like `alias docker=podman` does not work because Alchemy invokes the binary directly. You also need `gcx` installed (`nix develop` includes it).
- **Hosted OTLP backend (no containers).** Set `OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_EXPORTER_OTLP_HEADERS` in `apps/workshop/.env`. `pnpm dev` then skips the local container and exports there instead.

Switch to the starter branch and start the app:

```sh
git switch exercise/2-telemetry
pnpm dev          # app on http://localhost:1337 + local Grafana stack on http://localhost:3000
pnpm timed-poll   # run in a second terminal: starts a 10 s Timed Poll on a Poll of its own
```

Check that the local stack is up and accepting data. Run `gcx` from the repository root so it reads `.gcx.yaml` (context `lgtm-local`, datasources `prometheus`, `loki`, `tempo`).

```sh
docker ps --filter name=workshop-telemetry --format '{{.Status}}'
gcx config check --context lgtm-local
gcx datasources list
curl -s http://localhost:1337/api/otlp/status   # {"accepting":true} when the Worker can export
```

`gcx datasources list` prints JSON rather than a table. You don't need `pnpm seed`: `pnpm timed-poll` creates its own Presentation the first time.

## What's already there

`exercise/2-telemetry` sits on top of `exercise/1-timed-poll-solution` and adds the runtime wiring for this exercise:

| Piece                                       | What it does                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/facilitator/polls/:pollId/timer` | Facilitator endpoint taking `{ seconds }`. The Durable Object schedules `PollTimer.run` with `state.waitUntil`, like `LiveUpdates` schedules flushes. The run is not a root span yet, so it hangs off the ~10 ms request.                                                                                                                                                                                |
| `ResultsSink.layerWebHook`                  | `HttpClient`-based sink with a request timeout, posting to `RESULTS_WEBHOOK_URL`. Keeps trace propagation enabled because the dev receiver belongs to this app.                                                                                                                                                                                                                                          |
| `POST /api/dev/webhook`                     | Dev-only receiver (`ALCHEMY_DEV`). Stores the delivery as a log line, increments `workshop.webhook.received`, and answers after 1.5 s when cold (no delivery in the last 5 s), longer than the sink's 1 s timeout. The sink's retry 2 s later finds it warm, so every run stores its results twice. `RESULTS_WEBHOOK_URL` points here in dev.                                                            |
| `POST /api/dev/evict`                       | Dev-only route (`ALCHEMY_DEV`). Calls `state.abort()` on the Durable Object, catches the resulting RPC failure, and returns `202`.                                                                                                                                                                                                                                                                       |
| `pnpm timed-poll`                           | Starts a Timed Poll (10 s by default, `--seconds N`) through the Facilitator endpoint, on a Poll in a Presentation named "Exercise 2: Timed Polls" that it creates the first time. It waits for the Poll to close, then prints its status and the Dashboard link. `--evict` calls `POST /api/dev/evict` halfway through the wait. Later runs reuse the same Poll; `--new-poll` adds a fresh one instead. |

## Names

Server and browser HTTP spans are named `METHOD /route/:template` by `apps/workshop/src/server/HttpTracing.ts`. The dev receiver's server span is `POST /api/dev/webhook`. The outgoing webhook call from `ResultsSink.layerWebHook` has no route template, so its client span is named `POST`.

Effect metric names use dots. Prometheus converts dots to underscores, appends `_total` to counters, and splits histograms into `_bucket`, `_sum`, and `_count`.

| What                             | Effect / API name                                                                                     | Prometheus name (in `gcx`)                                        |
| -------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Facilitator endpoint             | `POST /api/facilitator/polls/:pollId/timer`                                                           | n/a                                                               |
| Run span                         | `PollTimer.run` (`root: true`, linked to request)                                                     | n/a                                                               |
| Delivery span                    | `ResultsSink.deliver`                                                                                 | n/a                                                               |
| Poll id span attribute           | `workshop.poll.id` (spans only, never a metric label)                                                 | n/a                                                               |
| Started counter                  | `workshop.timed_polls.started`                                                                        | `workshop_timed_polls_started_total`                              |
| Closed counter                   | `workshop.timed_polls.closed`                                                                         | `workshop_timed_polls_closed_total`                               |
| Failed counter                   | `workshop.timed_polls.failed`                                                                         | `workshop_timed_polls_failed_total`                               |
| Delivery outcomes counter        | `workshop.timed_polls.deliveries` (`outcome`: `ok` \| `retried` \| `failed`), one per run             | `workshop_timed_polls_deliveries_total`                           |
| Delivery duration histogram (ms) | `workshop.timed_polls.delivery.duration`, one observation per attempt, buckets around the 1 s timeout | `workshop_timed_polls_delivery_duration_bucket`, `_sum`, `_count` |
| Receiver count (already wired)   | `workshop.webhook.received`                                                                           | `workshop_webhook_received_total`                                 |
| Dev routes                       | `POST /api/dev/webhook`, `POST /api/dev/evict`                                                        | n/a                                                               |

Every counter and histogram recorded through `Telemetry.count` or `Telemetry.record` carries an `isolate` label. Because Workers isolates keep counters in memory and export them without a start time, sum across `isolate` when querying Prometheus, and avoid `increase()` since there is no initial zero sample and it misses an isolate's first increment.

## Step 1: Instrument `PollTimer`

**Goal.** Give `PollTimer.run` its own root trace linked to the starting request, add the five Timed Poll metrics, and verify them in the in-process tests.

**Files.** `apps/workshop/src/server/Telemetry.ts`, `apps/workshop/src/server/PollTimer.ts`, `apps/workshop/test/PollTimer.test.ts` (its `TestLayer` gives each test its own `MetricRegistry`).

**Done looks like.**

- `PollTimer.run` starts a root span (`root: true`) with a link back to the caller's span and carries `workshop.poll.id` as a span attribute.
- `PollTimer` records `workshop.timed_polls.started`, `workshop.timed_polls.closed`, `workshop.timed_polls.failed`, `workshop.timed_polls.deliveries` (with `outcome` label `ok`, `retried`, or `failed`), and `workshop.timed_polls.delivery.duration` (in milliseconds).
- `apps/workshop/test/PollTimer.test.ts` asserts those metrics in-process with `Metric.value`, and `pnpm --filter @workshop/app test PollTimer` and `pnpm check` pass.

**Hints.**

- Read `LiveUpdates.flush` and `LiveUpdates.record` in `apps/workshop/src/server/LiveUpdates.ts` for the detached root pattern: capture the caller span with `Effect.option(Effect.currentSpan)`, wrap the run in `Effect.withSpan("PollTimer.run", { root: true, links })`, and apply `Telemetry.detached` so inherited annotations do not leak onto the background run.
- Define the counters (`Metric.counter` with `incremental: true`) and millisecond histogram (`Metric.histogram` with custom `boundaries` that include the sink's timeout) in `apps/workshop/src/server/Telemetry.ts` beside `broadcastDuration`.
- Attach the `outcome` label with `Metric.withAttributes`, and keep `pollId` off every metric. Record through `Telemetry.count` and `Telemetry.record` so production and dev series carry the `isolate` label.
- Read a metric in a test with `Telemetry.value(metric, labels)`. It adds the `isolate` label that `Telemetry.count` and `Telemetry.record` add, which a bare `Metric.value` would miss, so it would read an empty series. `TestLayer` gives each test a fresh `MetricRegistry`.

## Step 2: Find the duplicate delivery

**Goal.** Run `pnpm timed-poll` a few times under `pnpm dev`, then have your agent query telemetry to explain why the webhook received more deliveries than Polls closed.

**Files and commands.** `pnpm dev`, `pnpm timed-poll`, `docs/agents/telemetry.md`, and the queries below.

**Done looks like.**

- You have the counter imbalance (`workshop_webhook_received_total > workshop_timed_polls_closed_total`).
- You have a trace showing a failed `ResultsSink.deliver` span with the receiver's `POST /api/dev/webhook` span nested under it, followed by a retry that delivered a second time.
- You have the logs for that trace showing the same Poll results stored twice, while `pnpm test` still passes.

**Hints.**

- Point your agent at `docs/agents/telemetry.md` and this file, then ask it why `workshop_webhook_received_total` is higher than `workshop_timed_polls_closed_total`.
- Follow the three-signal loop: PromQL spots the imbalance, TraceQL finds the failing runs on the wrong side of it, and LogQL pulls the stored payload for one `trace_id`.
- `ResultsSink.layerWebHook` leaves trace propagation on for the dev receiver, so `traceparent` crosses the HTTP hop and places `POST /api/dev/webhook` inside each delivery attempt. A production sink to a third-party service would turn propagation off: `Tracer.DisablePropagation` drops the client span and the header, and `HttpClient.TracerPropagationEnabled` set to `false` keeps the span and drops only the header.
- Because `PollTimer.run` runs under `state.waitUntil`, its spans and logs flush in one batch when the 10-second run finishes, not while it sleeps. Wait for a run to finish before querying.

## Step 3: Evict the Durable Object mid-wait

If time is short, the facilitator runs this step live. Do not fix the bug here; durability comes after the break.

**Goal.** Trigger an eviction halfway through a Timed Poll and check what metrics and traces show.

**Files and commands.** `pnpm timed-poll --evict`, the Dashboard at `http://localhost:1337/dashboard`, and the Step 3 queries below.

**Done looks like.**

- The Poll stays active on the Dashboard.
- `started > closed + failed` in Prometheus.
- The Worker's `POST /api/facilitator/polls/:pollId/timer` trace has only `Auth.facilitator` under it. A normal start also shows `TimedPolls.start` from the Durable Object.

**Hints.**

- `POST /api/dev/evict` calls `state.abort()` on the Durable Object, terminating the in-flight `state.waitUntil` work before the call's exporters flush. Every Durable Object span and log for that call vanishes, including `TimedPolls.start`.
- The Worker request is a separate event whose exporters flush normally, leaving a request span with nothing from the Durable Object under it.
- In local dev, the `started` increment survives the abort because the Worker and Durable Object share one isolate and metrics registry.

## `gcx` queries

These queries were checked against the local stack on 2026-12-04. Run all commands from the repository root so `gcx` picks up `.gcx.yaml`.

Every Worker reload or new isolate starts a new `isolate` series, and Prometheus drops a series from an instant query five minutes after its last sample. The sums below wrap each counter in `last_over_time(...[30m])`, as the Grafana dashboard does, so an earlier isolate's counts still add up.

### Check the stack and incoming data

```sh
# Confirms traces from the workshop service are arriving; expects at least one recent trace.
gcx traces query --since 5m -o table '{ resource.service.name = "workshop" }'
```

```sh
# Lists active Timed Poll metric names in Prometheus; expects started, closed, deliveries, and delivery_duration_*. failed appears only once a run has failed.
gcx metrics query -o table 'count by (__name__) ({__name__=~"workshop_timed_polls.*"})'
```

### Step 1 sanity checks

Run `pnpm timed-poll` once, wait 10 seconds for it to finish, then check the trace:

```sh
# Lists recent PollTimer.run traces; expects NAME to be PollTimer.run rather than POST /api/facilitator/polls/:pollId/timer.
gcx traces query --since 15m -o table '{ name = "PollTimer.run" }'
```

In the table output, `NAME` is the trace's root span, so seeing `PollTimer.run` confirms `root: true`. `docs/agents/telemetry.md` does not cover reading span links through `gcx`. To verify the link back to the starting request, open that `TRACE_ID` in Grafana (`http://localhost:3000/explore`, Tempo datasource) and check the clickable link on the `PollTimer.run` span.

### Step 2: Duplicate delivery

```sh
# Compares closed Polls to received webhooks summed across isolates; expects webhook_received > timed_polls_closed.
gcx metrics query -o table \
  'sum by (__name__) (last_over_time({__name__=~"workshop_(timed_polls_closed|webhook_received)_total"}[30m]))'
```

```sh
# Computes extra webhook deliveries across all isolates; expects one per closed run.
gcx metrics query -o table \
  'sum(last_over_time(workshop_webhook_received_total[30m])) - sum(last_over_time(workshop_timed_polls_closed_total[30m]))'
```

```sh
# Counts deliveries (one per run) by outcome across isolates; expects retried, one per run. ok and failed appear only when a run's first attempt succeeds or every attempt fails.
gcx metrics query -o table \
  'sum by (outcome) (last_over_time(workshop_timed_polls_deliveries_total[30m]))'
```

```sh
# Estimates p95 delivery duration in ms over 15m; expects a value near or above the sink's timeout.
gcx metrics query -o table \
  'histogram_quantile(0.95, sum by (le) (rate(workshop_timed_polls_delivery_duration_bucket[15m])))'
```

Because histogram buckets have no initial zero sample, `rate()` needs at least two pushed samples per isolate in the window. If that query returns empty after a single run, query the cumulative buckets directly with `histogram_quantile(0.95, sum by (le) (last_over_time(workshop_timed_polls_delivery_duration_bucket[30m])))`. Both gave about 1.4 s on the checked stack: half the attempts time out at 1 s, the retries take a few milliseconds.

```sh
# Finds traces where a failed ResultsSink.deliver still reached the webhook receiver; expects one trace per affected run.
gcx traces query --since 30m -o table \
  '{ name = "ResultsSink.deliver" && status = error } >> { name = "POST /api/dev/webhook" }'
```

Pick a `TRACE_ID` from the output above and read its logs:

```sh
# Reads workshop logs for one trace; expects two "Webhook stored Poll N ..." lines with the same results, about 2 s apart.
gcx logs query --since 30m -o table \
  '{service_name="workshop"} | trace_id="<TRACE_ID>"'
```

### Step 3: Evicted timer

```sh
# Compares started, closed, and failed counters summed across isolates; expects started > closed + failed.
gcx metrics query -o table \
  'sum by (__name__) (last_over_time({__name__=~"workshop_timed_polls_(started|closed|failed)_total"}[30m]))'
```

```sh
# Computes vanished runs across isolates (defaults missing closed or failed series to 0); expects at least 1.
gcx metrics query -o table \
  'sum(last_over_time(workshop_timed_polls_started_total[30m])) - ((sum(last_over_time(workshop_timed_polls_closed_total[30m])) or vector(0)) + (sum(last_over_time(workshop_timed_polls_failed_total[30m])) or vector(0)))'
```

```sh
# Lists recent timer-start requests; open each TRACE_ID with `gcx traces get`. The evicted one has no TimedPolls.start under it.
gcx traces query --since 15m -o table \
  '{ resource.service.name = "workshop" && name = "POST /api/facilitator/polls/:pollId/timer" }'
```

TraceQL cannot search directly for a missing child span, and an evicted call looks identical to one still waiting. That is why the counters (`started > closed + failed`) are the reliable signal that a run disappeared.

### Using another backend

If you export to a hosted OTLP backend instead of the local Grafana stack, skip `gcx` and ask the same three questions in that platform's query UI or CLI:

1. Sum the counters across `isolate` (`started`, `closed`, `failed`, `deliveries` by `outcome`, and `webhook.received`), plus p95 of `workshop.timed_polls.delivery.duration`.
2. Search traces for a failed `ResultsSink.deliver` with `POST /api/dev/webhook` under it (Step 2), and for `POST /api/facilitator/polls/:pollId/timer` spans (Step 3).
3. Filter `workshop` logs by the `trace_id` you found.

## If you're stuck

The `exercise/2-telemetry-solution` branch has a reference solution for Step 1 only. Try on your own first, then compare with:

```sh
git diff exercise/2-telemetry exercise/2-telemetry-solution
```

## Discussion questions

1. **The trace.** What did a run's trace look like before `root: true`? What does the link let you do now?
2. **The labels.** Which labels did you put on the delivery metrics, and what went on the span instead?
3. **The duplicate.** Which signal showed it first? Why did every test still pass?
4. **The vanished run.** What told you a run was gone? What would the trace alone have shown?
5. **Next block.** The timer died with the Durable Object, and the retry delivered twice. What would it take for a multi-step service to survive both?
