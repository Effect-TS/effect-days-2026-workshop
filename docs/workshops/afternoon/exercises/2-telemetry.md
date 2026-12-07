# Exercise 2: Catch it at runtime

## What you'll do

You'll instrument `PollTimer` with a detached root trace and metrics, then verify those metrics in-process with no backend. After that, you'll run the app against a telemetry stack and have your coding agent diagnose a duplicate webhook delivery and a vanished timer run.

Your metrics check two rules across every Timed Poll:

- Every Timed Poll that starts should either close or fail, so `started = closed + failed`. A run counts as `closed` only once it has delivered its results, so a run whose delivery fails counts as `failed`, never both.
- Every closed Poll should deliver its results once, so `delivered = closed`.

You have 20 minutes. Spend 10 minutes building with your coding agent, 5 minutes comparing with the people next to you, and the last 5 minutes discussing as a room.

## Before you start

You need a telemetry backend your agent can query:

- **Local Grafana stack (default).** You need a container runtime with `docker` on your `PATH`, or `DOCKER_BIN=podman` set in your shell or `apps/workshop/.env`. A shell alias like `alias docker=podman` won't work because Alchemy invokes the binary directly. You also need `gcx` installed. `nix develop` includes it. Otherwise, install it with `brew install gcx` or a release binary, as described in [telemetry.md](../../../development/telemetry.md#querying-with-gcx). The stack runs the `grafana/otel-lgtm` image, which is about 3 GB, so pull it before the workshop with `docker pull docker.io/grafana/otel-lgtm:0.41.2`.
- **Hosted OTLP backend (no containers).** Set `OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_EXPORTER_OTLP_HEADERS` in `apps/workshop/.env`. `pnpm dev` will skip the local container and export there instead.

Commit or discard your Exercise 1 work first, or `git switch` may refuse to leave the branch. This starter already contains the Exercise 1 reference solution. Then switch, reinstall, and start the app:

```sh
git switch exercise/2-telemetry
pnpm install      # this branch adds a script to package.json
pnpm dev          # app on http://localhost:1337 + local Grafana stack on http://localhost:3000
pnpm timed-poll   # run in a second terminal: starts a 10 s Timed Poll on a Poll of its own
```

Check that the local stack is up and accepting data. Run `gcx` from the repository root so it reads `.gcx.yaml`, which configures the `lgtm-local` context with the `prometheus`, `loki`, and `tempo` datasources.

```sh
docker ps --filter name=workshop-telemetry --format '{{.Status}}'
gcx config check --context lgtm-local
gcx datasources list
curl -s http://localhost:1337/api/otlp/status   # {"accepting":true} when the Worker can export
```

`gcx datasources list` prints JSON rather than a table. `docker ps` may show `(starting)` for the first minute; the stack already accepts data then. You don't need `pnpm seed`, because `pnpm timed-poll` creates its own Presentation the first time you run it.

You can ignore three messages along the way: `pnpm install`'s `Packages awaiting approval`, `pnpm dev`'s notice that a newer `alchemy` is available, and the `{"class":"hint",...}` JSON line `gcx` prints on stderr.

## What's already there

`exercise/2-telemetry` sits on top of `exercise/1-timed-poll-solution` and adds the runtime wiring for this exercise:

| Piece                                       | What it does                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/facilitator/polls/:pollId/timer` | Facilitator endpoint taking `{ seconds }`. The Durable Object schedules `PollTimer.run` with `state.waitUntil`, the same way `LiveUpdates` schedules flushes. Because the run isn't a root span yet, it hangs off the short request that started it.                                                                                                                                                                      |
| `ResultsSink.layerWebHook`                  | An `HttpClient` sink with a request timeout that POSTs to `RESULTS_WEBHOOK_URL`. It keeps trace propagation enabled because the dev receiver belongs to this app.                                                                                                                                                                                                                                                         |
| `POST /api/dev/webhook`                     | Dev-only receiver enabled under `ALCHEMY_DEV`, and the default `RESULTS_WEBHOOK_URL` in dev. It stores the delivery as a log line, increments `workshop.webhook.received`, and answers slowly when cold, outlasting the sink's 1 s timeout. The sink's retry then hits a warm receiver, so every run stores its results twice.                                                                                            |
| `POST /api/dev/evict`                       | Dev-only route enabled under `ALCHEMY_DEV`. It calls `state.abort()` on the Durable Object, catches the resulting RPC failure, and returns `202`.                                                                                                                                                                                                                                                                         |
| `pnpm timed-poll`                           | Starts a 10 s Timed Poll through the Facilitator endpoint, or `--seconds N` for another duration, on a Poll in a Presentation named "Timed Polls" that it creates on the first run. It waits for the Poll to close, then prints its status and the Dashboard link. Pass `--evict` to call `POST /api/dev/evict` halfway through the wait. Later runs reuse the same Poll unless you pass `--new-poll` to add a fresh one. |

## Names

`apps/workshop/src/server/HttpTracing.ts` names server and browser HTTP spans `METHOD /route/:template`. That gives the dev receiver's server span the name `POST /api/dev/webhook`. The outgoing webhook call from `ResultsSink.layerWebHook` has no route template, so its client span is just `POST`.

Effect metric names use dots. Prometheus converts dots to underscores, appends `_total` to counters, and splits histograms into `_bucket`, `_sum`, and `_count`.

| What                             | Effect / API name                                                                                     | Prometheus name (in `gcx`)                                        |
| -------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Facilitator endpoint             | `POST /api/facilitator/polls/:pollId/timer`                                                           | n/a                                                               |
| Run span                         | `PollTimer.run` (`root: true`, linked to request)                                                     | n/a                                                               |
| Delivery span                    | `ResultsSink.deliver`                                                                                 | n/a                                                               |
| Poll id span attribute           | `workshop.poll.id` (spans only, never a metric label)                                                 | n/a                                                               |
| Started counter                  | `workshop.timed_polls.started`                                                                        | `workshop_timed_polls_started_total`                              |
| Closed counter                   | `workshop.timed_polls.closed`, once per run after its results are delivered                           | `workshop_timed_polls_closed_total`                               |
| Failed counter                   | `workshop.timed_polls.failed`, once per run that fails, including `PollNotFound` and failed delivery  | `workshop_timed_polls_failed_total`                               |
| Delivery outcomes counter        | `workshop.timed_polls.deliveries` (`outcome`: `ok` \| `retried` \| `failed`), one per run             | `workshop_timed_polls_deliveries_total`                           |
| Delivery duration histogram (ms) | `workshop.timed_polls.delivery.duration`, one observation per attempt, buckets around the 1 s timeout | `workshop_timed_polls_delivery_duration_bucket`, `_sum`, `_count` |
| Receiver count (already wired)   | `workshop.webhook.received`                                                                           | `workshop_webhook_received_total`                                 |
| Dev routes                       | `POST /api/dev/webhook`, `POST /api/dev/evict`                                                        | n/a                                                               |

Every counter and histogram recorded through `Telemetry.count` or `Telemetry.record` carries an `isolate` label. Workers isolates keep counters in memory and export them without a start time, so sum across `isolate` when querying Prometheus. Avoid `increase()`, because there is no initial zero sample and it misses an isolate's first increment.

## Step 1: Instrument `PollTimer`

**Goal.** Give `PollTimer.run` its own root trace linked to the starting request, add the five Timed Poll metrics, and verify them in the in-process tests.

**Files.** `apps/workshop/src/server/Telemetry.ts`, `apps/workshop/src/server/PollTimer.ts`, and `apps/workshop/test/PollTimer.test.ts`.

**Done looks like.**

- `PollTimer.run` starts a root span with `root: true`, links back to the caller's span, and sets `workshop.poll.id` as a span attribute.
- `PollTimer` records `workshop.timed_polls.started`, `workshop.timed_polls.closed`, `workshop.timed_polls.failed`, `workshop.timed_polls.deliveries` with an `outcome` label of `ok`, `retried`, or `failed`, and `workshop.timed_polls.delivery.duration` in milliseconds.
- `apps/workshop/test/PollTimer.test.ts` asserts those metrics in-process with `Telemetry.value`, and both `pnpm --filter @workshop/app test PollTimer` and `pnpm check` pass.
- The five `it.todo` tests cover the metrics only. Nothing in-process checks the root span or its link, so check those at runtime with the [Step 1 sanity checks](#step-1-sanity-checks) once the app runs.

**Hints.**

- Read `LiveUpdates.flush` and `LiveUpdates.record` in `apps/workshop/src/server/LiveUpdates.ts` for the detached root pattern. Capture the caller span with `Effect.option(Effect.currentSpan)`, wrap the run in `Effect.withSpan("PollTimer.run", { root: true, links })`, and apply `Telemetry.detached` last, outside `withSpan`, as `LiveUpdates` does, so inherited annotations don't leak onto the background run or its root span.
- Define the counters and millisecond histogram in `apps/workshop/src/server/Telemetry.ts` beside `broadcastDuration`. Use `Metric.counter` with `incremental: true` for the counters, and `Metric.histogram` with custom `boundaries` that include the sink's timeout for the histogram.
- Attach the `outcome` label with `Metric.withAttributes`, and keep `pollId` off every metric. Record through `Telemetry.count` and `Telemetry.record` so production and dev series carry the `isolate` label.
- Read a metric in a test with `Telemetry.value(metric, labels)`. It adds the same `isolate` label as `Telemetry.count` and `Telemetry.record`. A bare `Metric.value` misses that label and reads an empty series. `TestLayer` gives each test a fresh `MetricRegistry`.

## Step 2: Find the duplicate delivery

**Goal.** Run `pnpm timed-poll` a few times under `pnpm dev`, then have your agent query telemetry to explain why the webhook received more deliveries than Polls closed.

Each run takes about 17 seconds. If time is short, run it twice and let your agent work through the queries, or follow along while the facilitator runs them.

**Files and commands.** `pnpm dev`, `pnpm timed-poll`, `docs/agents/telemetry.md`, and the queries below.

**Done looks like.**

- Prometheus shows `workshop_webhook_received_total > workshop_timed_polls_closed_total`.
- A trace shows a failed `ResultsSink.deliver` span with the receiver's `POST /api/dev/webhook` span nested under it, followed by a retry that delivers a second time.
- The logs for that trace show the same Poll results stored twice, even though `pnpm test` still passes.

**Hints.**

- Point your agent at `docs/agents/telemetry.md` and this file, then ask it why `workshop_webhook_received_total` is higher than `workshop_timed_polls_closed_total`.
- Work through all three signals in order. PromQL spots the imbalance, TraceQL finds the failing runs behind it, and LogQL pulls the stored payload for one `trace_id`.
- `ResultsSink.layerWebHook` leaves trace propagation on for the dev receiver, so `traceparent` crosses the HTTP hop and places `POST /api/dev/webhook` inside each delivery attempt. A production sink calling a third-party service would turn propagation off. `Tracer.DisablePropagation` drops both the client span and the header, while setting `HttpClient.TracerPropagationEnabled` to `false` keeps the span and drops only the header.
- Because `PollTimer.run` runs under `state.waitUntil`, its spans and logs flush in one batch when the run finishes, not while it sleeps. Wait for a run to finish before querying.

## Step 3: Evict the Durable Object mid-wait

If time is short, the facilitator runs this step live. Don't fix the bug here. Durability comes after the break.

**Goal.** Trigger an eviction halfway through a Timed Poll and check what metrics and traces show.

**Files and commands.** `pnpm timed-poll --evict`, the Dashboard at `http://localhost:1337/dashboard`, and the Step 3 queries below.

**Done looks like.**

- The Poll stays active on the Dashboard.
- `started > closed + failed` in Prometheus.
- The Worker's `POST /api/facilitator/polls/:pollId/timer` trace has only `Auth.facilitator` under it. A normal start also shows `TimedPolls.start` from the Durable Object.

**Hints.**

- `POST /api/dev/evict` calls `state.abort()` on the Durable Object, which kills the in-flight `state.waitUntil` work before the call's exporters flush. Every Durable Object span and log for that call vanishes, including `TimedPolls.start`.
- The Worker request runs as a separate event whose exporters flush normally, so you get a request span with nothing from the Durable Object under it.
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

Run `pnpm timed-poll` once, wait for it to finish, then check the trace:

```sh
# Lists recent PollTimer.run traces; expects NAME to be PollTimer.run rather than POST /api/facilitator/polls/:pollId/timer.
gcx traces query --since 15m -o table '{ name = "PollTimer.run" }'
```

In the table output, `NAME` is the trace's root span, so seeing `PollTimer.run` confirms `root: true`. To verify the link back to the starting request, print the trace as JSON and find `links` on the `PollTimer.run` span. Its `traceId` is base64, so decode it to hex to match the `POST /api/facilitator/polls/:pollId/timer` trace. You can also open the `TRACE_ID` in Grafana (`http://localhost:3000/explore`, Tempo datasource) and click the link on the `PollTimer.run` span.

```sh
# Prints the trace as OTLP JSON; the PollTimer.run span has one entry under links.
gcx traces get <TRACE_ID> -o json
```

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

Because histogram buckets have no initial zero sample, `rate()` needs at least two pushed samples per isolate in the window. If that query comes back empty after a single run, query the cumulative buckets directly with `histogram_quantile(0.95, sum by (le) (last_over_time(workshop_timed_polls_delivery_duration_bucket[30m])))`. Expect a value near or above the sink's 1 s timeout, since the first attempt times out while the retry answers quickly.

```sh
# Finds traces where a failed ResultsSink.deliver still reached the webhook receiver; expects one trace per affected run.
gcx traces query --since 30m -o table \
  '{ name = "ResultsSink.deliver" && status = error } >> { name = "POST /api/dev/webhook" }'
```

Pick a `TRACE_ID` from the output above and read its logs. The table drops leading zeros from trace ids, so if the id has fewer than 32 characters, pad it with `0`s on the left. Otherwise the logs query returns nothing.

```sh
# Reads workshop logs for one trace; expects two "Webhook stored Poll N ..." lines for the same Poll, the second from the retry.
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
# Lists recent timer-start requests; open each TRACE_ID with `gcx traces get -o table`. The evicted one has no TimedPolls.start under it.
gcx traces query --since 15m -o table \
  '{ resource.service.name = "workshop" && name = "POST /api/facilitator/polls/:pollId/timer" }'
```

TraceQL can't search directly for a missing child span, and an evicted call looks identical to one still waiting. That is why `started > closed + failed` in the counters is the reliable signal that a run disappeared.

### Using another backend

If you export to a hosted OTLP backend instead of the local Grafana stack, skip `gcx` and ask the same three questions in that platform's query UI or CLI:

1. Sum the counters across `isolate` (`started`, `closed`, `failed`, `deliveries` by `outcome`, and `webhook.received`), plus p95 of `workshop.timed_polls.delivery.duration`.
2. For Step 2, search traces for a failed `ResultsSink.deliver` with `POST /api/dev/webhook` under it. For Step 3, search for `POST /api/facilitator/polls/:pollId/timer` spans.
3. Filter `workshop` logs by the `trace_id` you found.

## If you're stuck

The `exercise/2-telemetry-solution` branch has a reference solution for Step 1 only. Try on your own first, then compare with:

```sh
git diff exercise/2-telemetry origin/exercise/2-telemetry-solution
```

The solution branch only exists as `origin/...` until you check it out, so name it that way.

## Discussion questions

1. **The trace.** What did a run's trace look like before `root: true`? What does the link let you do now?
2. **The labels.** Which labels did you put on the delivery metrics, and what went on the span instead?
3. **The duplicate.** Which signal showed it first? Why did every test still pass?
4. **The vanished run.** What told you a run was gone? What would the trace alone have shown?
5. **Next block.** The timer died with the Durable Object, and the retry delivered twice. What would it take for a multi-step service to survive both?
