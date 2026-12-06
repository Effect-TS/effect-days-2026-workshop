# Lecture 5: Wiring the durable runtime layer

This is the second lecture of Block 2 in the [afternoon session](../../workshops/afternoon/README.md), running 16:50 to 17:00, 10 minutes right before Exercise 4 from 17:00 to 17:20. The slides are built in `apps/slides/pages/runtime/` and wired into `apps/slides/slides.md`. Exercise 4 is built in [exercises/4-cluster.md](../../workshops/afternoon/exercises/4-cluster.md) and on the `exercise/4-cluster` and `exercise/4-cluster-solution` branches, listed in [branches.md](../../workshops/afternoon/branches.md). Every runtime claim below comes from a spike or the built branches, documented in [Decisions](#decisions), or is marked unverified.

**Thesis.** Exercise 3 gave the Timed Poll a durable workflow, yet `--evict` still lost the run because `WorkflowEngine.layerMemory` keeps its journal in the isolate. The fix is one layer. `ClusterWorkflowEngine` on `SingleRunner` writes every activity result and the `TimeLimit` clock as rows in the SQLite database the Durable Object already owns, right next to the `polls` table. `TimedPoll.ts` doesn't change. Two pieces around the engine make it work on a Durable Object. An alarm wakes the object when a clock comes due, and telemetry exporters outlive a single event so the engine's spans reach the backend.

**What participants leave with.** Participants learn where a persisted engine keeps its journal and clocks, why storage alone won't resume anything on a Durable Object, how the `started = closed + failed` rule confirms survival, and what an evicted run's trace looks like after it resumes.

**How it lands on Exercise 4.** Participants implement `ClusterEngine.layer` to turn the red restart and eviction tests green, swap that layer into `WorkshopObject.ts`, and watch `pnpm timed-poll --new-poll --evict` print `Poll N closed.` for the first time all afternoon.

## The story in one pass

1. Exercise 3's run still died because `WorkflowEngine.layerMemory` kept the journal and clock in the isolate. Slide 1.
2. The engine is a layer, so we swap the layer. `ClusterWorkflowEngine` on `SingleRunner` runs over the Durable Object's own SQLite, and `TimedPoll.ts` stays untouched. Slide 2.
3. Every step becomes a row in `cluster_messages` that you can query, and the durable sleep becomes a row with a `deliver_at`. Slide 3.
4. Rows don't run themselves. An alarm wakes the object, and the engine picks up whichever clock is due. Slide 4.
5. The Exercise 2 counters hold under `--evict`, and the evicted run's trace shows both isolates under one trace id. Slide 6.

Each slide answers the question the previous one raises. "Where should the journal live?" leads to the swap. "What does the new engine write?" leads to the rows. "Who reads the clock row after an eviction?" leads to the alarm. "How do I know it worked?" leads to the counters and the trace.

## Running order and time budget

| # | Slide                                                     | Part          | Time | Visual |
| - | --------------------------------------------------------- | ------------- | ---- | ------ |
| 0 | Wiring the durable runtime (hero)                         |               | 0:20 | no     |
| 1 | The journal died with the isolate                         | A: the gap    | 1:00 | yes    |
| 2 | Swap the engine, not the workflow                         | B: the swap   | 1:30 | yes    |
| 3 | Every step is a row in SQLite                             | B             | 1:30 | yes    |
| 4 | Something has to wake the object                          | B             | 2:00 | yes    |
| 6 | What the telemetry says now                               | C: the checks | 1:30 | yes    |
| 7 | Exercise 4: Make it survive, Instructions, and Discussion |               | 0:30 | no     |

Slide numbering jumps from 4 to 6 because Exercise 4 covers the restart test in `test/TimedPoll.test.ts` and Discussion card 03 rather than a slide. The built files under `apps/slides/pages/runtime/` keep the original numbers.

The lecture runs about 8 minutes 20 seconds in a 10-minute slot. If you run long, trim in this order. First, skip walking through every span on slide 6 and state the counters and missing-root rule from the notes, since the handout has the queries. Second, fold slide 1 into slide 2's first click. Last, stop slide 3 after click 2 on the `TimeLimit` row and summarize the remaining rows aloud.

## Slides

### 0. Wiring the durable runtime (hero)

Built as `apps/slides/pages/runtime/00-hero.md`. Section opener in the same style as the other hero slides, with eyebrow "Block 2 · Lecture 5" and subtitle "Same workflow, new engine".

### Part A: the gap

#### 1. The journal died with the isolate

**Message.** Exercise 3's workflow did everything right, yet it kept its journal and clock in memory that the eviction wiped out.

- Recap Exercise 3's discussion card 04 using the room's own result. After `pnpm timed-poll --new-poll --evict`, `started > closed + failed` and the Poll stays active.
- `WorkflowEngine.layerMemory` keeps the activity results and the `TimeLimit` clock inside the isolate. When `state.abort()` drops the isolate, the next one has no record of the run.
- Rebuilding a `layerMemory` engine after a restart makes `TimedPoll.poll(executionId)` return `None`, leaves the Poll `active`, and delivers nothing. See [The restart test](#the-restart-test).
- Ask the room where the journal should live instead. The answer sits inside the object already, in its SQLite database.

**Built slide.** `apps/slides/pages/runtime/01-journal-gap.md` with `Rt01v1Strips`, 2 clicks. Reuses Lecture 4 slide 7's workflow lane, a process strip above a storage shelf, placing `layerMemory` with the `ActivatePoll` journal entry and `TimeLimit` clock inside the process strip while `activate` writes `polls: Poll 42 active` to storage. Click 1 drops the eviction cut across the process strip, fades the process out, and shows `TimedPoll.poll(executionId) → None`. Click 2 highlights the storage shelf holding only the active Poll row with `no journal rows · no TimeLimit clock` and a `run lost` badge.

### Part B: the swap

#### 2. Swap the engine, not the workflow

**Message.** The persisted engine plugs into the same `WorkflowEngine` socket, so only the file that builds the layer changes.

- In `WorkshopObject.ts`, replace `Layer.provide(WorkflowEngine.layerMemory)` with `Layer.provide(ClusterEngine.layer)`. `ClusterEngine.ts` builds `ClusterWorkflowEngine.layer` on `SingleRunner.layer` with `runnerStorage: "memory"`, `shardingConfig: { entityMessagePollInterval: "1 second" }`, `Digest.layerWebCrypto`, and `Layer.orDie`. It pulls its `SqliteClient` from the layer already wired a few lines down over `state.raw.storage`.
- `TimedPoll.ts`, `PollTimer.ts`, and every caller stay untouched. The swap type-checks with no edits outside `WorkshopObject.ts` once the engine layer ends in `Layer.orDie`. That's needed because `SingleRunner.layer` reads `ShardingConfig` from the environment and can fail with `ConfigError`, while the object's layer build allows no errors.
- `SingleRunner` is a one-process cluster made of `Sharding`, a no-op runner transport, and SQL message storage. One Durable Object is one process, so it fits.
- Speaker note on the other engine from Lecture 4 slide 9. `CloudflareWorkflowEngine` gives each execution its own Durable Object. Activities would run outside `WorkshopObject`, call `WorkshopRoom` over RPC, and require a new package plus four new Durable Object classes. That design suits a fleet of workflows, just not a 20-minute exercise. See [Decisions](#decisions).

**Built slide.** `apps/slides/pages/runtime/02-swap-engine.md` with `Rt02v3LayerStack`, 2 clicks. Draws `PollTimer`, `TimedPoll`, and the `WorkflowEngine` socket stacked over the bottom storage bar, `WorkflowEngine.layerMemory` in isolate memory. Click 1 drops the memory bar out to an `unplugged` box on the right and brings in `ClusterEngine.layer` over Durable Object SQLite, showing `ClusterWorkflowEngine.layer`, `SingleRunner.layer`, and `SqlClient` over `state.raw.storage`. Click 2 marks the three upper bars unchanged with checkmarks, shows `0 lines changed` for `PollTimer.ts`, `TimedPoll.ts`, and every caller, and displays the one-line diff in `WorkshopObject.ts`.

#### 3. Every step is a row in SQLite

**Message.** The engine writes every finished step and the durable sleep as rows in `cluster_messages`, inside the same SQLite file as the `polls` table.

- A single run writes ten rows in order for its execution id: the initial `run` payload, `activity` `ActivatePoll`, a `run` targeting entity type `Workflow/-/DurableClock` named `TimeLimit` with a `deliver_at`, a `deferred` `DurableClock/TimeLimit` once the clock fires, `ClosePoll`, `SnapshotResults`, `DeliverResults` attempt 1, `Activity.retry/DeliverResults/1`, `DurableClock/Activity.retry/DeliverResults/1`, and `DeliverResults` attempt 2. Activity results go into `cluster_replies`.
- These are the journal entries from Lecture 4 slide 4, now sitting on disk. The `entity_id` column holds the execution id, such as `d91da054…` for Poll 42.
- Every message row also stores `trace_id` and `span_id`, so the receiver's spans still attach to the run's trace.
- `SqlMessageStorage` creates `cluster_messages`, `cluster_replies`, and `cluster_migrations` on first use. They sit alongside `polls`, `responses`, and `effect_sql_migrations`.

**Built slide.** `apps/slides/pages/runtime/03-journal-rows.md` with `Rt03v2Query`, 4 clicks. Shows a terminal running `sqlite3` against the object's `.sqlite` file under `apps/workshop/.alchemy/local/` and querying `select tag, entity_type, deliver_at, payload from cluster_messages where entity_id = 'd91da054…'`. Click 1 reveals `run` and `ActivatePoll`. Click 2 reveals the `Workflow/-/DurableClock` `TimeLimit` row with its highlighted `deliver_at`. Click 3 reveals the `deferred` `DurableClock/TimeLimit` row plus `ClosePoll` and `SnapshotResults`. Click 4 reveals `DeliverResults` attempt 1, the two retry sleep rows, and `DeliverResults` attempt 2. The speaker notes carry the 10-row count, `cluster_replies`, `trace_id` and `span_id`, and the shared file with `polls`.

#### 4. Something has to wake the object

**Message.** A clock row only matters if something wakes up to read it. On a Durable Object, nothing runs until a request or an alarm arrives, so the object keeps one alarm set for the next thing that's due.

- After `state.abort()`, the rows are safe on disk, yet an evicted object sits idle until a request or alarm arrives. Waking it rebuilds the services, and `Sharding` picks up the due clock and finishes the run with no outside request. See [The alarm is the starter's job, and it follows `CloudflareCluster`](#the-alarm-is-the-starters-job-and-it-follows-cloudflarecluster) for the measured timings.
- A Durable Object gets only one alarm, and Timed Polls can overlap. `WakeAlarm.ts` copies the pattern Effect's `CloudflareCluster` uses in `entityStorage.ts` and `entityRuntime.ts`. Starting a poll calls `armBy` to move the alarm only earlier. When the alarm fires, `onAlarm` waits until nothing in `cluster_messages` is due, then calls `rearm` to set the next wake-up from unprocessed rows, picking either the earliest `deliver_at` or a 5-second heartbeat while rows without one are in flight, or deletes the alarm once nothing remains.
- `ClusterEngine.layer` lowers `entityMessagePollInterval` from its 10-second default to `"1 second"` so runs finish inside `pnpm timed-poll`'s 5-second slack. See [`entityMessagePollInterval` is 1 second, in `ClusterEngine.layer`](#entitymessagepollinterval-is-1-second-in-clusterenginelayer).
- Tie this back to Lecture 4 slide 3. The alarm is the one item from the hand-written checklist that remains. The starter ships it already wired, since it's platform plumbing rather than the lesson.

**Built slide.** `apps/slides/pages/runtime/04-wake-object.md` with `Rt04Wake`, 3 clicks. Shows two lanes, "No alarm" and "With an alarm", on a 0 to 20 s axis, each stacking a process track over a storage track holding the `TimeLimit · deliver_at 10 s` row. Click 0 shows the no-alarm lane waiting on `TimeLimit`. Click 1 drops the eviction line at 5 s and sweeps `nothing runs` across the rest of the track. Click 2 slides in the alarm lane, already cut at 5 s. Click 3 pulses an `alarm` pill at 10.5 s on the storage track and brings in `replay`, `close`, `snapshot`, and `deliver` one by one. The speaker notes carry the measured timings, the alarm rule, overlapping polls, `entityMessagePollInterval`, and how clusters outside Cloudflare wake suspended workflows through long-lived runners polling storage and failing over shards after `shardLockExpiration`, 35 s by default.

### Part C: the checks

Slide 5 isn't in the deck. Exercise 4 covers the restart test in `test/TimedPoll.test.ts` and Discussion card 03, so slide 4 hands straight off to slide 6.

#### 6. What the telemetry says now

**Message.** The Exercise 2 rule that caught the lost run, `started = closed + failed`, now holds under `--evict`, and the evicted run's trace picks up where it left off.

- In the spike, six runs with four evictions gave `started 6`, `closed 6`, `failed 0`, and `received 6`. Both rules held.
- `pnpm timed-poll --new-poll --evict` prints `Poll N closed.` In Exercise 3 it printed `still active`.
- A normal run produces the Exercise 3 tree: `PollTimer.run`, `TimedPoll.execute`, `ActivatePoll`, `WorkflowEngine.scheduleClock`, the resumed run under `WorkflowEngine.deferredDone`, two `DeliverResults` attempts, and the receiver's spans. This engine adds `Workflow/TimedPoll.client.run` spans while the caller waits for its reply.
- An evicted run keeps its trace id, so the resumed run after the alarm lands in the original trace. The root, `PollTimer.run` and `TimedPoll.execute`, is missing because it was still open when the isolate died, so Tempo shows the rest with a missing parent. Pre-eviction spans arrive only if the 5-second periodic export fires before `--evict` hits at 5 seconds.
- Getting the engine's spans to the backend takes one extra line in `WorkshopObject.ts`. Without it, none of them arrive. See [The engine's spans need exporters that outlive an event](#the-engines-spans-need-exporters-that-outlive-an-event).
- A resumed run's `closed` count exports on a later event, so send one more request before querying the counters.

**Built slide.** `apps/slides/pages/runtime/06-telemetry-now.md` with `Rt06v3TwoIsolates`, 3 clicks. Shows the evicted run's waterfall for Poll 42 with execution id `d91da054…`, coloured by isolate, with a hatched gap band breaking the axis between 45 ms and 10.55 s and an eviction line at 5 s. Click 0 shows isolate 1's spans. Click 1 reveals the gap band, the 5 s line, and the `Isolate 1 evicted` label. Click 2 reveals isolate 2's spans, including replayed `ActivatePoll` at 2 ms, `ClosePoll`, `SnapshotResults`, and both `DeliverResults` attempts, plus the `Isolate 2` label stacked below `Isolate 1 evicted`. Click 3 reveals the dashed `PollTimer.run › TimedPoll.execute` root row at the top and `parent missing` badges on both `Workflow/TimedPoll.run` rows. The counters, export timing, and `trace_id` lookup live in the speaker notes.

### 7. Exercise 4: Make it survive, Instructions, and Discussion

Built as `apps/slides/pages/runtime/07-exercise-4.md`. Follows the same three-slide layout as Exercises 1 to 3: the `Make it survive` kickoff hero with subtitle "Back the Workflow with Effect Cluster", an `Instructions` slide listing the three steps and pointing to `docs/workshops/afternoon/exercises/4-cluster.md`, and a `Discussion` slide with four click-to-reveal cards on the swap, the wake-up, the restart test, and the trace, handing off to the closing at 17:20.

## Exercise 4: how the lecture feeds it

### Rules telemetry should confirm

- `started = closed + failed` after `pnpm timed-poll --new-poll --evict`. In Exercise 3 the same command left `started > closed + failed`.
- `received = closed` still holds, with `workshop_webhook_received_total` matching `workshop_timed_polls_closed_total`.
- The receiver's logs show one store and one skip per run, including evicted runs. On an evicted run, the `WorkshopObject` alarm line appears right before them.
- `pnpm timed-poll --new-poll --evict` prints `Poll N closed.`
- A normal run's trace has the full workflow tree under `PollTimer.run`, as in Exercise 3.
- An evicted run keeps its trace id, so the resumed run lands in the original trace without its root. Grab the `trace_id` from the run's `Webhook stored Poll N` log line to look it up.

Send one more request to the app before querying the counters, because a resumed run's counters export on a later event.

### Names

| What                    | Name                                                                                                                            | Notes                                                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engine layer            | `ClusterWorkflowEngine.layer`                                                                                                   | From `effect/cluster`. Needs `Sharding` and `MessageStorage`                                                                                                     |
| One-process cluster     | `SingleRunner.layer({ runnerStorage: "memory" })`                                                                               | From `effect/cluster`. Provides `Sharding`, `Runners`, and `MessageStorage`. Needs `SqlClient` and `Digest`. Fails with `ConfigError`, so end with `Layer.orDie` |
| Digest                  | `Digest.layerWebCrypto`                                                                                                         | From `effect/crypto`. Hashes over-length message keys                                                                                                            |
| Poll interval           | `shardingConfig: { entityMessagePollInterval: "1 second" }`                                                                     | Set in `ClusterEngine.layer`, so the tests use it too. The default is 10 seconds                                                                                 |
| Engine module           | `apps/workshop/src/server/ClusterEngine.ts`, exporting `layer`                                                                  | Shared by `WorkshopObject.ts` and the two cluster tests                                                                                                          |
| Alarm module            | `apps/workshop/src/server/WakeAlarm.ts`, where `make(storage)` returns `armBy`, `rearm`, and `onAlarm`                          | Logs `WorkshopObject alarm: resuming due workflows` each time it fires                                                                                           |
| Instance telemetry      | `Alchemy.Telemetry.provideProcessTelemetry()`                                                                                   | Wraps the instance's `Layer.buildWithScope` in `WorkshopObject.ts`, with `Scope.provide(instanceScope)`                                                          |
| Alarm handler           | `alarm` on `WorkshopObjectShape`, typed `Cloudflare.DurableObjectShape["alarm"]`                                                | Optional. Alchemy dispatches it as a lifecycle handler, never over RPC                                                                                           |
| Restart test            | `"a restart mid-wait finishes the run once"` in `apps/workshop/test/TimedPoll.test.ts`                                          | Ships written and red on `exercise/4-cluster`                                                                                                                    |
| Eviction test (renamed) | `"evicting keeps a running Timed Poll, which closes on time"` in `apps/workshop/test/TimedPolls.test.ts`                        | Was `"evicting drops a running Timed Poll, which never closes"`                                                                                                  |
| Tables                  | `cluster_messages`, `cluster_replies`, `cluster_migrations`                                                                     | `SqlMessageStorage` creates these in the Durable Object's SQLite                                                                                                 |
| Entity types            | `Workflow/TimedPoll`, `Workflow/-/DurableClock`                                                                                 | `entity_id` is the execution id, `d91da054…` for Poll 42                                                                                                         |
| Client span             | `Workflow/TimedPoll.client.run`                                                                                                 | Repeats under `TimedPoll.execute` while the caller waits for the reply                                                                                           |
| Kept from Exercise 3    | `TimedPoll`, `ActivatePoll`, `ClosePoll`, `SnapshotResults`, `DeliverResults`, `TimeLimit`, `idempotencyKey`, `Idempotency-Key` | Unchanged, because `TimedPoll.ts` is unchanged                                                                                                                   |
| Kept from Exercise 2    | `workshop.timed_polls.started`, `.closed`, `.failed`, `workshop.webhook.received`                                               | Same Prometheus names                                                                                                                                            |

### The starter adds

Here is what `exercise/4-cluster` adds under `apps/workshop/` on top of `exercise/3-workflow-solution`:

- `src/server/ClusterEngine.ts` with a placeholder `layer` and a TODO, typed `Layer.Layer<WorkflowEngine, never, SqlClient>`.
- `src/server/WakeAlarm.ts`, the wake-up alarm modelled on Effect's `CloudflareCluster`. `armBy` only moves the alarm earlier, and `onAlarm` logs, waits until nothing in `cluster_messages` is due, and then calls `rearm` to set the next wake-up from unprocessed rows or delete the alarm. If `cluster_messages` doesn't exist yet, it counts as nothing pending. In `src/server/WorkshopObject.ts`, `startTimedPoll` arms it for the time limit plus 500 ms, the `alarm` handler runs `onAlarm`, and `WorkshopObjectShape` adds an optional `alarm` typed `Cloudflare.DurableObjectShape["alarm"]`. This is platform plumbing rather than the lesson, and slide 4 explains it.
- `Alchemy.Telemetry.provideProcessTelemetry()` around the instance's `Layer.buildWithScope`, so the engine's fibers export their spans. It's harmless on `layerMemory`.
- `src/server/TimedPolls.ts`, where `TimedPollsLayer` now accepts a timers layer that needs `SqlClient`. Its previous type, `Layer.Layer<PollTimer, E, WorkshopRoom | ResultsSink>`, rejects the cluster engine.
- A `workflowEngine` option on `test/TestApp.ts`, defaulting to `WorkflowEngine.layerMemory`.
- Two red tests that spell out the gap, just like Exercise 1's starter. The restart test in `test/TimedPoll.test.ts` is written in full against `ClusterEngine.layer`, and the renamed eviction test in `test/TimedPolls.test.ts` runs with `workflowEngine: ClusterEngine.layer` and expects `closed`. Both fail while the placeholder is in place. The restart test caps its poll loop at 60 one-second steps so it fails fast on `layerMemory` instead of hanging.

### Participants, in order

1. **Write the engine layer.** Slide 2. Implement `layer` in `src/server/ClusterEngine.ts` using `ClusterWorkflowEngine.layer`, `SingleRunner.layer({ runnerStorage: "memory", shardingConfig: { entityMessagePollInterval: "1 second" } })`, and `Digest.layerWebCrypto`, ending with `Layer.orDie`. You're done when `pnpm check` passes and `pnpm --filter @workshop/app test PollTimer TimedPoll` reports 21 passed.
2. **Plug it into the Durable Object.** Slides 2 and 4. In `src/server/WorkshopObject.ts`, replace `Layer.provide(WorkflowEngine.layerMemory)` with `Layer.provide(ClusterEngine.layer)` and leave `src/server/TimedPoll.ts` alone. You're done when `pnpm check` and `pnpm test` pass, reporting 287 passed in `@workshop/app` on `exercise/4-cluster-solution`, and `git diff --stat` shows no changes to `TimedPoll.ts`.
3. **Check it under `pnpm dev`.** Slides 4 and 6. Run `pnpm timed-poll --new-poll`, then `pnpm timed-poll --new-poll --evict`. You're done when the evicted run prints `Poll N closed.`, the counters show `started = closed + failed` and `received = closed`, the logs show the alarm line followed by one store and one skip, and the evicted run's trace holds both halves of the run.
4. **Bonus: read the journal and the alarm.** Slides 3 and 4. Open the object's `.sqlite` file under `apps/workshop/.alchemy/local/`, list the `cluster_messages` rows for one execution id to see which row the alarm woke the engine for, and read `src/server/WakeAlarm.ts` to explain why starting a poll only moves the alarm earlier.

## Decisions

Spikes on 2026-12-06 against `exercise/3-workflow-solution` on `effect` 4.2.0 and `alchemy` 2.0.0-beta.87 produced the measurements below, alongside results from the built `exercise/4-cluster` and `exercise/4-cluster-solution` branches.

### The engine: `ClusterWorkflowEngine` on `SingleRunner`, over the Durable Object's SQLite

| Option                                                                                     | `alchemy.run.ts` and `WorkshopObject.ts`                                                                                                                                                                                                                                                                                                                             | `--evict` under `pnpm dev`                                                                                                                                                                                                                         | Tests                                                                                                                                                                                                    | Stability                                                       | Risk for 20 minutes                                                                            |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **`ClusterWorkflowEngine` on `SingleRunner`, `SqlClient` = the object's storage** (chosen) | No change to `alchemy.run.ts`. In `WorkshopObject.ts`, swap one layer (with `Layer.orDie`) and add the alarm.                                                                                                                                                                                                                                                        | Survives with the alarm (measured). Without it, the run waits for the next request (measured).                                                                                                                                                     | In-process on `@effect/sql-sqlite-node`. `TestClock` drives it, the existing `suspended` helper works, and the restart test passes in-process (measured).                                                | `unstable`, the same marker as `WorkflowEngine` and `Workflow`. | Low. One new file and a few lines; the alarm and telemetry come with the starter.              |
| **`CloudflareWorkflowEngine`, through `AlchemyCloudflareCluster.make` in `Worker.ts`**     | No change to `alchemy.run.ts`, since `make` registers the four Durable Object classes from the Worker's init. Adds `@effect/platform-cloudflare` 4.2.0, which isn't in the catalog. Activities run in a `ClusterWorkflow` object per execution, so `TimedPoll.layer` needs a `WorkshopRoom` that forwards over RPC, and `WorkshopObject` needs the workflow binding. | Unverified here. Upstream's miniflare test "wakes a durable clock through the workflow alarm across an isolate restart" covers the mechanism. `--evict` aborts `WorkshopObject`, which no longer holds the run, so the check means something else. | Not in-process. The engine needs a `DurableObjectNamespace`; Effect's own unit tests use a fake SQL store and unexported `internal/*` modules, and the integration tests bundle a worker into miniflare. | `experimental` since 4.1.3.                                     | High. New package, new objects, a cross-object `WorkshopRoom`, and no in-process restart test. |
| **`CloudflareWorkflowEngine.layer({ workflowNamespace })` on its own**                     | As above, and you declare the workflow Durable Object class yourself (`CloudflareDurableObjectPrograms.makeClusterWorkflowProgram`).                                                                                                                                                                                                                                 | Unverified.                                                                                                                                                                                                                                        | As above.                                                                                                                                                                                                | `experimental` since 4.1.3.                                     | Highest.                                                                                       |
| **`ClusterWorkflowEngine` on `CloudflareCluster`**                                         | Not buildable. `CloudflareCluster.layer` provides `Sharding`, `WorkflowEngine` (using `CloudflareWorkflowEngine`), and `PersistedQueueFactory`, with no `MessageStorage`. `ClusterWorkflowEngine.layer` requires `Sharding \| MessageStorage`.                                                                                                                       | n/a                                                                                                                                                                                                                                                | n/a                                                                                                                                                                                                      | n/a                                                             | n/a                                                                                            |

- Exercise 4 uses `ClusterWorkflowEngine` on `SingleRunner`, backed by the Durable Object's own SQLite. This is the only option where the change stays inside `WorkshopObject` as one engine layer. The journal sits in storage the object already owns, the restart test runs in-process, and the learning objective in `docs/workshops/afternoon/README.md`, "swap its in-memory engine for an `effect/cluster` runtime layer", holds.
- `CloudflareWorkflowEngine` doesn't fit the workshop's local testing loop because it needs a `DurableObjectNamespace` instead of running in-process, and the workshop doesn't test in production. Choosing `SingleRunner` gives up the Durable-Object-per-execution model and an engine that arms its own alarm. Slide 2's speaker notes cover that trade-off.
- `ClusterWorkflowEngine` on `CloudflareCluster` isn't a valid combination in the source. On Cloudflare, Effect Cluster uses `CloudflareCluster`, whose workflow engine is `CloudflareWorkflowEngine`.

### Runner storage is in memory, message storage is SQL

- `SingleRunner.layer` runs with `runnerStorage: "memory"`. Because one Durable Object is one runner, there are no shard locks to share. On every wake, the runner claims all shards again and reads due messages from `cluster_messages`, which is how the evicted run resumed in the spike.
- We didn't test the default `runnerStorage: "sql"` on the Durable Object's SQLite.

### The alarm is the starter's job, and it follows `CloudflareCluster`

- The starter ships `WakeAlarm.ts` already wired into `WorkshopObject.ts` with an optional `alarm` field on `WorkshopObjectShape`. Participants don't write the alarm because it's platform plumbing rather than the lesson. Lecture 4 slide 7, `apps/slides/pages/durable/07-durable-sleep.md`, and its outline already preview this split: the clock is a stored row, and a Durable Object alarm wakes the object to read it.
- A Durable Object runs no code until a request or an alarm arrives. In the spike without an alarm, a 10-second run evicted at 5 s was still active at 47 s when the first request arrived, and closed about a second later.
- With a plain alarm set for the time limit plus 500 ms, the spike's alarm fired at 11.5 s, results stored at 11.7 s, and the retry skipped at 13.8 s, with no other request. Two runs through `pnpm timed-poll --new-poll --evict` both printed `Poll N closed.`
- One object shares a single alarm across overlapping polls, so a plain `setAlarm` on start would let a later, shorter poll overwrite an earlier poll's wake-up, by reasoning rather than a separate run. Effect's `CloudflareCluster` avoids this by deriving one alarm per object from stored state via `armAlarm`, `nextAlarmAt`, and `rearm` in `.repos/effect/packages/platform/cloudflare/src/internal/entityStorage.ts` and `entityRuntime.ts`. `WakeAlarm.ts` copies that pattern against `SqlMessageStorage`'s `cluster_messages` table, using `processed = 0`, `MIN(deliver_at)`, and a 5-second heartbeat while rows without a `deliver_at` remain unprocessed. In the spike with two overlapping polls, Poll A ran for 20 s, Poll B started 2 s later for 8 s, eviction hit at 5 s, and no requests arrived afterwards. Poll B stored its results at 11.7 s, Poll A stored at 21.7 s, and the alarm deleted itself.
- Reading `cluster_messages` directly couples the starter to an internal table of an `unstable` module, matching what Effect's own Cloudflare runtime does with its tables. A version bump that renames columns would break the alarm, not the workflow.
- Returning `alarm` directly from `WorkshopObject.make` failed typecheck against `WorkshopObjectShape`, so the shape adds an optional `readonly alarm?: Cloudflare.DurableObjectShape["alarm"]`. That exposes `alarm` on the stub type even though Alchemy treats `alarm` as a reserved lifecycle handler in `RESERVED_DURABLE_OBJECT_HANDLERS` and never dispatches it over RPC. We rejected both a cast, which triggers lint rules as a type hole, and waiting for Alchemy to split RPC shapes from lifecycle handlers.

### `entityMessagePollInterval` is 1 second, in `ClusterEngine.layer`

- `ClusterEngine.layer` passes `shardingConfig: { entityMessagePollInterval: "1 second" }` to `SingleRunner.layer`. Because `WorkshopObject.ts`, `test/TimedPoll.test.ts`, and `test/TimedPolls.test.ts` all import `ClusterEngine.layer`, the Durable Object and the cluster tests share the same setting.
- With the 10-second default, `Sharding` could spot a due clock up to 10 seconds late. In the spike, that stretched a 10-second run to 22.2 seconds. Setting `entityMessagePollInterval` to `"1 second"` brought the same run down to 12.5 seconds, inside `pnpm timed-poll`'s 5-second slack.
- On the built `exercise/4-cluster-solution` branch, all 287 tests in `@workshop/app` pass with this setting.

### Unit tests stay on `layerMemory`

- `TestApp` defaults to `WorkflowEngine.layerMemory`, and only the restart test in `test/TimedPoll.test.ts` and the eviction test in `test/TimedPolls.test.ts` use `ClusterEngine.layer`. That repeats Lecture 2's seam idea: pick the engine per test.
- When we swapped every test to the cluster engine in the spike, four tests that move `TestClock` by 24 hours through `TestApp`, `test/Joining.test.ts`, `test/PresenterTokens.test.ts`, and two in `test/Telemetry.test.ts`, timed out because `Sharding`'s background loops run on every interval the jump crosses. The `PollNotFound` test in `test/PollTimer.test.ts` also hung because the caller waits for its reply on the clock and that test never advances it. One `TestClock.adjust("100 millis")` settled it.
- In that spike, restricting the cluster engine to `test/TimedPolls.test.ts` and `test/TimedPoll.test.ts` got 288 of 289 tests passing. The one failure was the eviction test, which saw `closed` where Exercise 3 expected `active`. Exercise 4 flips that assertion, and the built `exercise/4-cluster-solution` branch passes all 287 tests in `@workshop/app`.

### The restart test

- `test/TimedPoll.test.ts` tests eviction in-process by building `SqliteClient.layer({ filename: ":memory:" })` from `@effect/sql-sqlite-node`, `WorkshopRoom`, `TestWebCrypto`, and `RecordingResultsSink` once, then building `ClusterEngine.layer` and `TimedPoll.layer` inside a separate `Scope` via `Layer.buildWithScope`.
- In the spike, a plain run suspended after three polls of `TimedPoll.poll`, completed right after `TestClock.adjust("10 seconds")`, and made one delivery in 275 ms.
- For the spike's restart case, starting with `{ discard: true }`, closing the engine's scope after suspension, which finished without moving the clock, advancing `TestClock` past the time limit, and rebuilding on the same SQLite reached `Complete` after one 1-second step, with the Poll closed and one delivery in 95 ms.
- As a control in the spike, the same steps on `WorkflowEngine.layerMemory` returned `None` from `TimedPoll.poll` after the rebuild, left the Poll `active`, and made no delivery.

### The engine's spans need exporters that outlive an event

- `WorkshopObject.ts` wraps the instance's `Layer.buildWithScope` in `Alchemy.Telemetry.provideProcessTelemetry()` with `Scope.provide(instanceScope)`.
- Without that fix in the spike, metrics and logs worked while the trace broke. `PollTimer.run` → `TimedPoll.execute` showed ten or more `Workflow/TimedPoll.client.run` polls backing off at 0, 0.3, 0.6, 1.1, 1.7, 2.7, 4.2, 6.5, and 10 s…, plus the receiver's spans, with no `ActivatePoll`, `DeliverResults`, or `WorkflowEngine.*` span at all.
- The cause is how Alchemy scopes exporters. `buildEventTelemetry` in `.repos/alchemy-effect/packages/alchemy/src/TelemetryRuntime.ts` builds OTLP exporters once per event, fetch, RPC call, or alarm, inside that event's scope. Object activation runs outside any event's telemetry, so fibers that `Sharding` forks there get Effect's default tracer, which records span ids and exports nothing. Layer order can't fix it because there's no long-lived exporter to put outermost. Even making `startTimedPoll` the first request after an eviction, so one event both built the engine and held the run open, still exported none of the engine's spans.
- Wrapping the instance build in `Alchemy.Telemetry.provideProcessTelemetry()` with `Scope.provide(instanceScope)` builds bound OTLP exporters once for the life of the instance on periodic export intervals. Under `pnpm dev` in the spike, a normal run sent the full workflow tree, `Migrator.run` and SQL spans from activation arrived too, and metrics didn't double, showing one series per isolate.
- Alchemy documents `provideProcessTelemetry` for server processes and notes that `workerd` pins I/O to the event. Inside a Durable Object under `pnpm dev`, it exported cleanly, just like the workflow's webhook `fetch` from `Sharding`'s fibers. We didn't check deployed behaviour because the workshop runs under `pnpm dev`.
- On an evicted run, resumed spans land under the original trace id because `cluster_messages` rows store `trace_id` and `span_id`. Pre-eviction spans arrive only if the 5-second periodic export runs before `--evict` hits at 5 seconds, which happened in one of three spike runs. The open root, `PollTimer.run` and `TimedPoll.execute`, is always lost.
- We rejected `CloudflareTracer` from `@effect/platform-cloudflare` because it records spans in Cloudflare's own tracing rather than the local OTLP stack.

### `ClusterEngine.ts` holds the engine layer

- One module, `apps/workshop/src/server/ClusterEngine.ts`, exports `layer` combining `ClusterWorkflowEngine.layer` over `SingleRunner.layer` with `runnerStorage: "memory"` and the 1-second poll interval, plus `Digest.layerWebCrypto` and `Layer.orDie`. `WorkshopObject.ts`, `test/TimedPoll.test.ts`, and `test/TimedPolls.test.ts` all share it while `TimedPoll.ts` stays untouched.
- The module name names the implementation rather than the interface, passing on `WorkflowEngineLayer.ts` and on building inline copies in the object and tests.

### The restart test ships written and red

- `exercise/4-cluster` ships the restart test in full, with a bounded 60-step poll loop so it fails fast on `layerMemory`, along with the flipped eviction test, both wired to `ClusterEngine.layer`'s placeholder so they fail until Step 1 implements the engine.
- That repeats Exercise 1, where a missing `PollTimer.layer` drove the red tests. Having participants write the scoped restart test themselves would eat up the 20 minutes, while hiding it in the solution would keep the room from watching it turn green.

### Timing

- On 2026-12-06, a general-purpose agent started from the built `exercise/4-cluster` branch with the handout and worked through Exercise 4 with no access to the solution. Going from Before you start to the end of Step 3 took 3 minutes 22 seconds: 16 seconds for Step 1, 22 seconds for Step 2, and 92 seconds for Step 3, covering `pnpm dev`, both `pnpm timed-poll` runs, and the telemetry checks. Both runs printed `Poll N closed.`, `started = closed + failed` and `received = closed` held, the evicted run's resumed spans appeared in its original trace, and all 287 tests in `@workshop/app` passed.
- The code change is small, and the TODO plus the Names table point right to the answer. Participants will spend most of their 10 building minutes reading the handout, prompting, waiting for `pnpm dev`, and inspecting the trace rather than waiting on the agent. Because this is the last exercise before the closing, some slack helps, and anyone who finishes early has the bonus, reading `cluster_messages` and explaining `WakeAlarm.ts`. For Step 3, keep two notes in mind: counters include earlier exercises' runs so check equality rather than totals, and an evicted run's trace id comes from its `Webhook stored` log line.

### No slide compares the engines

- Ten minutes only fits one engine. The comparison lives in slide 2's speaker notes and the table above.
