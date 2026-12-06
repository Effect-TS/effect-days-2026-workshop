# Exercise 4: Back the Workflow with Effect Cluster

## What you'll do

You will swap the Timed Poll's `WorkflowEngine.layerMemory` for Effect Cluster's `ClusterWorkflowEngine`, which keeps the workflow's journal and durable clocks in the Durable Object's own SQLite. `TimedPoll.ts` doesn't change. When you are done:

- A restart test passes: it throws the engine away while a run waits, builds a new one on the same SQLite, and the run finishes and delivers once.
- `pnpm timed-poll --new-poll --evict` prints `Poll N closed.` for the first time this afternoon.
- The Exercise 2 rule holds under eviction: `started = closed + failed`.
- The evicted run's trace keeps its trace id, and the resumed run shows up in it.

You have 20 minutes: 10 minutes to build with your coding agent, 5 minutes to compare with the people next to you, and the last 5 minutes to discuss as a room. Point your coding agent at `AGENTS.md`, `.repos/effect/packages/effect/src/cluster/`, and this handout, then use `pnpm check`, `pnpm test`, and `gcx` to steer it.

## Before you start

Switch to the starter branch and check what fails before making any changes:

```sh
git switch exercise/4-cluster
pnpm check
pnpm --filter @workshop/app test PollTimer TimedPoll
```

`exercise/4-cluster` sits on top of `exercise/3-workflow-solution`. `pnpm check` passes. The test filter runs three files and two tests fail, on purpose: `"a restart mid-wait finishes the run once"` in `TimedPoll.test.ts` and `"evicting keeps a running Timed Poll, which closes on time"` in `TimedPolls.test.ts` (19 passed, 2 failed). They fail because `ClusterEngine.layer` is still the in-memory engine. `pnpm test` shows the same two failures, with 285 passed in `@workshop/app`.

For Step 3 you need the same telemetry backend as in Exercises 2 and 3: the local Grafana stack (Docker or `DOCKER_BIN=podman`, and `gcx` on your `PATH`, run from the repository root), or a hosted OTLP backend set in `apps/workshop/.env`.

## What's already there

| File                                         | What it gives you                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/workshop/src/server/ClusterEngine.ts`  | `layer: Layer.Layer<WorkflowEngine, never, SqlClient>`, a placeholder that is still `WorkflowEngine.layerMemory`, with a TODO. This is the file you change in Step 1.                                                                                                                                                              |
| `apps/workshop/src/server/WakeAlarm.ts`      | The Durable Object's alarm, modelled on Effect's Cloudflare cluster runtime. Starting a Timed Poll moves the alarm earlier (`armBy`). When it fires, `onAlarm` logs `WorkshopObject alarm: resuming due workflows`, waits until nothing in `cluster_messages` is due, then re-arms from what's still pending or deletes the alarm. |
| `apps/workshop/src/server/WorkshopObject.ts` | Already wires the alarm (`startTimedPoll` arms it, `alarm` runs `onAlarm`), and builds the services under `Alchemy.Telemetry.provideProcessTelemetry()` so the engine's fibers export their spans. It still provides `WorkflowEngine.layerMemory`: you swap that in Step 2.                                                        |
| `apps/workshop/src/server/TimedPolls.ts`     | `TimedPollsLayer(timers)` now accepts a timers layer that needs `SqlClient`, so a test app can run the persisted engine over its SQLite. `evict` still rebuilds that layer, as an evicted Durable Object rebuilds its services.                                                                                                    |
| `apps/workshop/test/TestApp.ts`              | A `workflowEngine` option, `WorkflowEngine.layerMemory` by default.                                                                                                                                                                                                                                                                |
| `apps/workshop/test/TimedPoll.test.ts`       | The restart test. The engine and the workflow are built in a scope of their own (`startEngine`). The test starts a run, waits until it suspends, closes that scope, moves the clock past the time limit, builds a new engine over the same SQLite, and polls until the run completes (`finished`, which gives up after 60 steps).  |
| `apps/workshop/test/TimedPolls.test.ts`      | The eviction test, built with `workflowEngine: ClusterEngine.layer` and now expecting the Poll to close after `client.dev.evict()`.                                                                                                                                                                                                |

The other unit tests stay on `WorkflowEngine.layerMemory` on purpose. See the hints in Step 1.

## Names

| What                 | Name                                                                                                                            | Notes                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Engine module        | `ClusterEngine.layer` in `apps/workshop/src/server/ClusterEngine.ts`                                                            | Shared by `WorkshopObject.ts` and the two tests                                  |
| Engine               | `ClusterWorkflowEngine.layer`                                                                                                   | From `effect/cluster`. Needs `Sharding` and `MessageStorage`                     |
| One-process cluster  | `SingleRunner.layer({ runnerStorage: "memory" })`                                                                               | From `effect/cluster`. Provides `Sharding` and `MessageStorage` over `SqlClient` |
| Digest               | `Digest.layerWebCrypto`                                                                                                         | From `effect/crypto`. `SingleRunner` needs it                                    |
| Poll interval        | `shardingConfig: { entityMessagePollInterval: "1 second" }`                                                                     | How often the engine looks for due messages. The default is 10 seconds           |
| Tables               | `cluster_messages`, `cluster_replies`, `cluster_migrations`                                                                     | Created in the Durable Object's SQLite on first use                              |
| Entity types         | `Workflow/TimedPoll`, `Workflow/-/DurableClock`                                                                                 | `entity_id` is the execution id, `d91da054…` for Poll 42                         |
| Client span          | `Workflow/TimedPoll.client.run`                                                                                                 | Repeats under `TimedPoll.execute` while the caller waits for its reply           |
| Alarm log line       | `WorkshopObject alarm: resuming due workflows`                                                                                  | Logged each time the alarm fires                                                 |
| Kept from Exercise 3 | `TimedPoll`, `ActivatePoll`, `ClosePoll`, `SnapshotResults`, `DeliverResults`, `TimeLimit`, `idempotencyKey`, `Idempotency-Key` | Unchanged, because `TimedPoll.ts` is unchanged                                   |
| Kept from Exercise 2 | `workshop.timed_polls.started`, `.closed`, `.failed`, `workshop.webhook.received`                                               | Same Prometheus names                                                            |

## Steps

### Step 1: Write the engine layer

- **Goal.** Replace the placeholder in `ClusterEngine.ts` with `ClusterWorkflowEngine.layer` running on `SingleRunner.layer({ runnerStorage: "memory", shardingConfig: { entityMessagePollInterval: "1 second" } })`, with `Digest.layerWebCrypto`. Keep the declared type.
- **File:** `apps/workshop/src/server/ClusterEngine.ts`
- **Done when:** `pnpm check` passes and `pnpm --filter @workshop/app test PollTimer TimedPoll` shows all three files green (21 passed).
- **Hints:**
  1. Look up `ClusterWorkflowEngine.layer` and `SingleRunner.layer` in `.repos/effect/packages/effect/src/cluster/` for what each one needs and provides.
  2. `SingleRunner.layer` reads its `ShardingConfig` from the environment, so its error type is `ConfigError`. The declared type has `never` in the error channel: end the layer with `Layer.orDie`.
  3. `runnerStorage: "memory"`: one Durable Object is one runner, so there are no shard locks to share. Messages and replies still go to SQL.
  4. Don't swap the other unit tests to this engine. The engine's background loops run on every interval a `TestClock` jump crosses, so the 24-hour tests elsewhere time out, and a caller waits for its reply on the clock, so a test that never moves the clock (`PollNotFound`) hangs. Pick the engine per test, like any other seam.

### Step 2: Plug it into the Durable Object

- **Goal.** In `WorkshopObject.ts`, replace `Layer.provide(WorkflowEngine.layerMemory)` with `Layer.provide(ClusterEngine.layer)`. The `SqliteClient` it needs is the one already provided a few lines below, over `state.raw.storage`. Update the comment above it.
- **File:** `apps/workshop/src/server/WorkshopObject.ts`
- **Done when:** `pnpm check` and `pnpm test` pass (287 passed in `@workshop/app`), and `git diff --stat` shows no change to `TimedPoll.ts`.

### Step 3: Check it under `pnpm dev`

- **Goal.** Run Timed Polls with and without an eviction, and confirm with metrics, traces and logs that the evicted run finished.
- **Commands:**

  ```sh
  pnpm dev                              # app on http://localhost:1337 + Grafana on http://localhost:3000
  pnpm timed-poll --new-poll            # in a second terminal
  pnpm timed-poll --new-poll --evict
  ```

- **Done when:**
  - Both runs print `Poll N closed.`
  - `started = closed + failed` and `received = closed` in Prometheus.
  - A normal run's trace has the full workflow tree under `PollTimer.run`, as in Exercise 3.
  - The evicted run's trace, found from the `trace_id` on its `Webhook stored` log line, holds the resumed run (`Workflow/-/DurableClock.run`, `ClosePoll`, `SnapshotResults`, `DeliverResults`) with its root missing.
  - The logs show `WorkshopObject alarm: resuming due workflows`, then one `Webhook stored Poll N` and one `Webhook skipped Poll N`.

## `gcx` queries

Run these from the repository root. After a run, make one more request to the app (open the Dashboard, or run `pnpm timed-poll --new-poll` again) before querying counters: a resumed run's counters are exported with a later event. The counters include every run in the last 30 minutes, earlier exercises too, so check that they're equal, not what they add up to.

```sh
# Compares started, closed and failed across isolates; expects started = closed + failed.
gcx metrics query -o table \
  'sum by (__name__) (last_over_time({__name__=~"workshop_timed_polls_(started|closed|failed)_total"}[30m]))'
```

```sh
# Compares closed Polls to received webhooks; expects them to match.
gcx metrics query -o table \
  'sum by (__name__) (last_over_time({__name__=~"workshop_(timed_polls_closed|webhook_received)_total"}[30m]))'
```

An evicted run's trace has no `PollTimer.run` root, so start from its logs: the receiver's `Webhook stored Poll N` line carries the run's `trace_id`.

```sh
# Reads the alarm line and the receiver's lines; note the trace_id on the evicted Poll's lines.
gcx logs query --since 30m -o table \
  '{service_name="workshop"} |~ "alarm|Webhook"'
```

```sh
# Prints the span tree for one trace. For an evicted run, expect a missing root and the resumed run under it.
gcx traces get <TRACE_ID>
```

The spans from before an eviction (the first `ActivatePoll` and `WorkflowEngine.scheduleClock`) show up only if the exporter flushed them before the eviction. It exports every 5 seconds and `--evict` fires at 5 seconds, so they may or may not be there. The resumed run always arrives. The root, `PollTimer.run` with `TimedPoll.execute`, never does: it was still open when the isolate went away.

## Bonus

1. Open the Durable Object's SQLite file under `apps/workshop/.alchemy/local/` (the `WorkshopObject` folder) and list the `cluster_messages` rows for one execution id: `select tag, entity_type, deliver_at, processed, payload from cluster_messages where entity_id = '<executionId>'`. Which row did the alarm wake the engine for?
2. Read `WakeAlarm.ts`. Why does starting a Timed Poll only move the alarm earlier, and what would go wrong with a plain `setAlarm`?

## If you're stuck

The reference solution lives on `exercise/4-cluster-solution`, one commit on top of `exercise/4-cluster`:

```sh
git diff exercise/4-cluster exercise/4-cluster-solution
```

## Discussion questions

1. **The swap.** What changed, and what didn't? Why does `TimedPoll.ts` not need to know the engine changed?
2. **The wake-up.** The journal was in SQLite. Why did the run still need an alarm to finish after an eviction?
3. **The restart test.** What does closing the engine's scope stand for? Why does the same test fail on `layerMemory`?
4. **The trace.** Why is the evicted run's root span missing, and why do the resumed spans still land in the same trace?
