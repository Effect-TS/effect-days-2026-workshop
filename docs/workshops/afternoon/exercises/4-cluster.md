# Exercise 4: Back the workflow with Effect Cluster

## What you'll do

You'll swap the Timed Poll's `WorkflowEngine.layerMemory` for Effect Cluster's `ClusterWorkflowEngine`, which stores the workflow's journal and durable clocks in the Durable Object's own SQLite. `TimedPoll.ts` doesn't change. When you're done:

- The restart test passes. It throws the engine away while a run is waiting, builds a new one on the same SQLite, and sees the run finish and deliver once.
- `pnpm timed-poll --new-poll --evict` prints `Poll N closed.` for the first time this afternoon.
- The Exercise 2 rule, `started = closed + failed`, holds under eviction.
- The evicted run's trace keeps its trace id, and the resumed run shows up in it.

You have 20 minutes: 10 minutes to build with your coding agent, 5 minutes to compare with the people next to you, and the last 5 minutes to discuss as a room. Point your coding agent at `AGENTS.md`, `.repos/effect/packages/effect/src/cluster/`, and this handout, then use `pnpm check`, `pnpm test`, and `gcx` to steer it.

## Before you start

Commit or discard your Exercise 3 work first, or `git switch` may refuse to leave the branch. This starter already contains the Exercise 3 reference solution. Then switch and check what fails before making any changes:

```sh
git switch exercise/4-cluster
pnpm install
pnpm check
pnpm --filter @workshop/app test PollTimer TimedPoll
```

`exercise/4-cluster` sits on top of `exercise/3-workflow-solution`. `pnpm check` passes, and the test filter runs three files with 19 passed and 2 failed on purpose: `"a restart mid-wait finishes the run once"` in `TimedPoll.test.ts` and `"evicting keeps a running Timed Poll, which closes on time"` in `TimedPolls.test.ts`. Both fail because `ClusterEngine.layer` is still the in-memory engine. `pnpm test` shows the same two failures, with 285 passed in `@workshop/app`.

For Step 3, you need the same telemetry backend you used in Exercises 2 and 3. Use the local Grafana stack with Docker or `DOCKER_BIN=podman` and `gcx` on your `PATH` ([install notes](../../../development/telemetry.md#querying-with-gcx)), run from the repository root. You can also use a hosted OTLP backend configured in `apps/workshop/.env`.

## What's already there

| File                                         | What it gives you                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/workshop/src/server/ClusterEngine.ts`  | Exports `layer: Layer.Layer<WorkflowEngine, never, SqlClient>` as a placeholder still pointing to `WorkflowEngine.layerMemory`, with a TODO. This is the file you change in Step 1.                                                                                                                                                             |
| `apps/workshop/src/server/WakeAlarm.ts`      | The Durable Object's alarm, modelled on Effect's Cloudflare cluster runtime. Starting a Timed Poll calls `armBy` to move the alarm earlier. When the alarm fires, `onAlarm` logs `WorkshopObject alarm: resuming due workflows`, waits until nothing in `cluster_messages` is due, then re-arms from what's still pending or deletes the alarm. |
| `apps/workshop/src/server/WorkshopObject.ts` | Already wires the alarm so `startTimedPoll` arms it and `alarm` runs `onAlarm`. It also builds the services under `Alchemy.Telemetry.provideProcessTelemetry()` so the engine's fibers export their spans. It still provides `WorkflowEngine.layerMemory`, which you swap in Step 2.                                                            |
| `apps/workshop/src/server/TimedPolls.ts`     | `TimedPollsLayer(timers)` now accepts a timers layer that needs `SqlClient`, so a test app can run the persisted engine over its SQLite. `evict` still rebuilds that layer, just like an evicted Durable Object rebuilds its services.                                                                                                          |
| `apps/workshop/test/TestApp.ts`              | Adds a `workflowEngine` option, defaulting to `WorkflowEngine.layerMemory`.                                                                                                                                                                                                                                                                     |
| `apps/workshop/test/TimedPoll.test.ts`       | Holds the restart test. `startEngine` builds the engine and workflow in their own scope. The test starts a run, waits until it suspends, closes that scope, and moves the clock past the time limit. It then builds a new engine over the same SQLite and polls with `finished`, which gives up after 60 steps, until the run completes.        |
| `apps/workshop/test/TimedPolls.test.ts`      | The eviction test, built with `workflowEngine: ClusterEngine.layer` and now expecting the Poll to close after `client.dev.evict()`.                                                                                                                                                                                                             |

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

  The tests don't enforce `runnerStorage` or `entityMessagePollInterval`. Both still pass without them, so set them because of what they do, described in hint 3 and the Names table. Without the 1-second interval, a resumed run waits up to 10 seconds for the engine to notice its due message, and `pnpm timed-poll` can print `is still active` before the run finishes.
- **File:** `apps/workshop/src/server/ClusterEngine.ts`
- **Done when:** `pnpm check` passes and `pnpm --filter @workshop/app test PollTimer TimedPoll` shows all three files green with 21 passed.
- **Hints:**
  1. Look up `ClusterWorkflowEngine.layer` and `SingleRunner.layer` in `.repos/effect/packages/effect/src/cluster/` for what each one needs and provides.
  2. `SingleRunner.layer` reads its `ShardingConfig` from the environment, so its error type is `ConfigError`. Since the declared type has `never` in the error channel, end the layer with `Layer.orDie`. Without it, `pnpm typecheck` reports `TS2375` with a hint about `exactOptionalPropertyTypes`. Skip that line and read the next one, `Type 'ConfigError' is not assignable to type 'never'`.
  3. Use `runnerStorage: "memory"` because one Durable Object is a single runner with no shard locks to share. Messages and replies still go to SQL.
  4. Don't swap the other unit tests to this engine. Its background loops tick on every interval a `TestClock` jump crosses, which makes the 24-hour tests elsewhere time out. A caller also waits for its reply on the clock, so a test that never moves the clock, like `PollNotFound`, hangs. Pick the engine per test, just like any other dependency.

### Step 2: Plug it into the Durable Object

- **Goal.** In `WorkshopObject.ts`, replace `Layer.provide(WorkflowEngine.layerMemory)` with `Layer.provide(ClusterEngine.layer)`. The `SqliteClient` it needs is the one already provided a few lines below, over `state.raw.storage`. Update the comment above it.
- **File:** `apps/workshop/src/server/WorkshopObject.ts`
- **Done when:** `pnpm check` and `pnpm test` pass with 287 passed in `@workshop/app`, and `git diff --stat` shows no change to `TimedPoll.ts`.

### Step 3: Check it under `pnpm dev`

- **Goal.** Run Timed Polls with and without an eviction, and confirm with metrics, traces, and logs that the evicted run finished.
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
  - Find the evicted run's trace from the `trace_id` on its `Webhook stored` log line. Its root is missing, so the trace shows two detached subtrees: `Workflow/-/DurableClock.run`, and the resumed `Workflow/TimedPoll.run` with its replayed `ActivatePoll`, `ClosePoll`, `SnapshotResults`, and `DeliverResults` spans.
  - The logs show `WorkshopObject alarm: resuming due workflows`, then one `Webhook stored Poll N` and one `Webhook skipped Poll N`. Every run logs the alarm line, often twice about 5 seconds apart because the alarm re-arms while messages are still pending. Every run also logs one store and one skip, because the cold receiver times out the first attempt.

## `gcx` queries

Run these from the repository root. After a run finishes, send one more request to the app before querying counters, such as opening the Dashboard or running `pnpm timed-poll --new-poll` again. A later event is what triggers export of a resumed run's counters.

The counters include every run from the last 30 minutes, and that window still holds the run Exercise 3's `--evict` lost on purpose. The queries group by `isolate` so you can check your own runs. Every code change reloads the Worker and starts a new isolate, while `--evict` under `pnpm dev` keeps the same one. So after Step 2, all your Exercise 4 runs land on the newest isolate, and its rows should balance. There's no `failed` row unless a run has failed.

```sh
# Compares started, closed and failed per isolate; expects started = closed + failed for your newest isolate.
gcx metrics query -o table \
  'sum by (isolate, __name__) (last_over_time({__name__=~"workshop_timed_polls_(started|closed|failed)_total"}[30m]))'
```

```sh
# Compares closed Polls to received webhooks per isolate; expects them to match for your newest isolate.
gcx metrics query -o table \
  'sum by (isolate, __name__) (last_over_time({__name__=~"workshop_(timed_polls_closed|webhook_received)_total"}[30m]))'
```

An evicted run's trace has no `PollTimer.run` root, so start from its logs. The receiver's `Webhook stored Poll N` line carries the run's `trace_id`.

```sh
# Reads the alarm line and the receiver's lines; note the trace_id on the evicted Poll's lines.
gcx logs query --since 30m -o table \
  '{service_name="workshop"} |~ "alarm|Webhook"'
```

The `trace_id` is the last field of a long row. Add `| grep -o 'trace_id=[0-9a-f]*'` to the command to pull it out.

```sh
# Prints the span tree for one trace. For an evicted run, expect "Detached subtrees (2)" instead of a root.
gcx traces get -o table <TRACE_ID>
```

Without `-o table`, `gcx` detects a coding agent and prints raw OTLP JSON instead of a tree.

The pre-eviction spans, the first `ActivatePoll` and `WorkflowEngine.scheduleClock`, only show up if the exporter flushed them before the eviction. Because the exporter flushes every 5 seconds and `--evict` fires at 5 seconds, they may or may not be there. The resumed run always arrives. The root, `PollTimer.run` with `TimedPoll.execute`, never arrives because it was still open when the isolate went away.

## Bonus

1. Open the Durable Object's SQLite file in the `WorkshopObject` folder under `apps/workshop/.alchemy/local/`. It's the one named with 64 hex characters, not `metadata.sqlite`. List the `cluster_messages` rows for one execution id with `select tag, entity_type, deliver_at, processed, payload from cluster_messages where entity_id = '<executionId>'`. `nix develop` includes `sqlite3`. Without it, Node can run the query:

   ```sh
   node -e 'const db = new (require("node:sqlite").DatabaseSync)(process.argv[1]); console.table(db.prepare(process.argv[2]).all())' <FILE> "<QUERY>"
   ```

   Which row did the alarm wake the engine for?
2. Read `WakeAlarm.ts`. Why does starting a Timed Poll only move the alarm earlier, and what would go wrong with a plain `setAlarm`?

## If you're stuck

The reference solution lives on `exercise/4-cluster-solution`, one commit on top of `exercise/4-cluster`:

```sh
git diff exercise/4-cluster origin/exercise/4-cluster-solution
```

The solution branch only exists as `origin/...` until you check it out, so name it that way.

## Discussion questions

1. **The swap.** What changed, and what didn't? Why does `TimedPoll.ts` not need to know the engine changed?
2. **The wake-up.** The journal was in SQLite. Why did the run still need an alarm to finish after an eviction?
3. **The restart test.** What does closing the engine's scope stand for? Why does the same test fail on `layerMemory`?
4. **The trace.** Why is the evicted run's root span missing, and why do the resumed spans still land in the same trace?
