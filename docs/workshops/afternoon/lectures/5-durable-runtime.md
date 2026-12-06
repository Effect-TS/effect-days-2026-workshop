# Lecture 5: Wiring the durable runtime layer

The second lecture of Block 2 in the [afternoon session](../README.md) (16:50 to 17:00, 10m), and the setup for Exercise 4 (17:00 to 17:20). Status: outline, no slides yet. Exercise 4 is built: the handout is [exercises/4-cluster.md](../exercises/4-cluster.md), and the branches are `exercise/4-cluster` and `exercise/4-cluster-solution` (see [branches.md](../branches.md)). Every runtime claim below comes from a spike or the built branches (see [Decisions](#decisions)) or is marked unverified.

**Thesis:** Exercise 3 gave the Timed Poll a durable shape, and `--evict` still lost the run because `WorkflowEngine.layerMemory` keeps the journal in the isolate. The fix is one layer. `ClusterWorkflowEngine` on `SingleRunner` writes every activity result and the `TimeLimit` clock as rows in the SQLite the Durable Object already has, next to the `polls` table. `TimedPoll.ts` doesn't change. The platform still needs three things. An alarm, so something wakes the object when a clock is due. Exporters that outlive a single event, so the engine's spans reach the backend. And a test that proves a restart: close the engine mid-wait, rebuild it on the same SQLite, and check the run finishes and delivers once.

**What participants leave with:** where a persisted engine keeps its journal and clocks, why storage alone doesn't resume anything on a Durable Object, how to test a restart in-process, which telemetry rule (`started = closed + failed`) tells you the run survived, and what an evicted run's trace looks like when it resumes.

**How it lands on Exercise 4:** participants write the engine layer, a red restart test turns green, they swap it into `WorkshopObject.ts`, and `pnpm timed-poll --new-poll --evict` prints `Poll N closed.` for the first time this afternoon.

## The story in one pass

1. Exercise 3's run still died, and the trace says why: the journal lived in the isolate. (slide 1)
2. The engine is a layer, so swap the layer. `ClusterWorkflowEngine` on `SingleRunner` runs over the Durable Object's own SQLite, and `TimedPoll.ts` stays as it is. (slide 2)
3. The journal becomes rows you can query, and the durable sleep becomes a row with a `deliver_at`. (slide 3)
4. Rows don't run themselves. An alarm wakes the object, and the engine picks up the clock that's due. (slide 4)
5. You check it with the Exercise 2 counters and the run's trace under `pnpm dev` with `--evict`. (slide 6)

Each slide answers the question the previous one raises. "Where should the journal live?" leads to the swap. "What does the new engine write?" leads to the rows. "Who reads the clock row after an eviction?" leads to the alarm. "How do I know it worked?" leads to the counters and the trace.

## Running order and time budget

| # | Slide                                   | Part        | Time | Visual |
| - | --------------------------------------- | ----------- | ---- | ------ |
| 0 | Wiring the durable runtime layer (hero) |             | 0:20 | no     |
| 1 | The journal died with the isolate       | A: the gap  | 1:00 | yes    |
| 2 | Swap the engine, not the workflow       | B: the swap | 1:30 | yes    |
| 3 | The journal is rows next to your Polls  | B           | 1:30 | yes    |
| 4 | Something has to wake the object        | B           | 2:00 | yes    |
| 6 | What the telemetry says now             | C           | 1:30 | yes    |
| 7 | Exercise 4 kickoff and instructions     |             | 0:30 | no     |

Slide 5 (the restart test) was cut, so that's about 8 minutes 20 seconds. If it runs long, cut in this order: drop slide 6's trace click and keep the counters (the handout has the queries), fold slide 1 into slide 2's first click, then drop slide 3's last click (the `polls` table beside the journal).

## Slides

### 0. Wiring the durable runtime layer (hero)

Hero, same style as the other section openers. Subtitle: "Same workflow, new engine. Make `--evict` survive."

### Part A: the gap

#### 1. The journal died with the isolate

**Message:** Exercise 3's workflow did everything right, and it still kept its journal and its clock in memory that the eviction threw away.

- Recap Exercise 3's discussion card 04 with the room's own result: after `pnpm timed-poll --new-poll --evict`, `started > closed + failed` and the Poll stays active.
- `WorkflowEngine.layerMemory` keeps the activity results and the `TimeLimit` clock in the isolate. `state.abort()` drops the isolate, so the next one has no record of the run.
- Measured in the spike: rebuilding a `layerMemory` engine after a restart, `TimedPoll.poll(executionId)` returns `None`, the Poll is `active` and nothing is delivered.
- Ask the room where the journal should live. The answer is already in the object: its SQLite.

**Visual options:**

1. **Slide 7's strips, honest version.** Lecture 4's `Dur07aStrips` workflow lane, with the `TimeLimit` token drawn on the process strip instead of the storage shelf, labelled `layerMemory`. Click 1: the eviction cuts the strip and the token goes with it. Click 2: the shelf below is empty except for the `polls` row.
2. **The answer to card 04.** The discussion card from slide 12 of Lecture 4 on the left, and the counters from a real `--evict` run on the right (`started` one above `closed + failed`) with the script's line `Poll N is still active: the run never finished.`
3. **Plugboard, looking inside the plug.** Lecture 4's `Dur09v1EnginePlugboard` with `layerMemory` plugged in. Click 1 zooms into the plug and shows the journal and clock inside it, inside the isolate box. Click 2 greys the isolate box out.

**Recommended:** 1. Slide 4 reuses the same strips with the token moved down to the shelf, so the room sees the one thing that changes.

**Chosen:** 1, retitled "The journal died with the isolate", built as `pages/runtime/01-journal-gap.md` with `Rt01v1Strips`.

### Part B: the swap

#### 2. Swap the engine, not the workflow

**Message:** the persisted engine plugs into the same `WorkflowEngine` socket, and the only file that changes is the one that builds the layer.

- In `WorkshopObject.ts`, `Layer.provide(WorkflowEngine.layerMemory)` becomes `Layer.provide(ClusterEngine.layer)`. `ClusterEngine.ts` holds `ClusterWorkflowEngine.layer` on `SingleRunner.layer({ runnerStorage: "memory" })`, with `Digest.layerWebCrypto`. The `SqliteClient` it needs is the one already provided a few lines down, over `state.raw.storage`.
- `TimedPoll.ts`, `PollTimer.ts` and every caller stay unchanged. In the spike the swap type-checked with no change outside `WorkshopObject.ts`, once the engine layer ended in `Layer.orDie`: `SingleRunner.layer` reads `ShardingConfig` from the environment and can fail with `ConfigError`, and the object's build allows no errors.
- `SingleRunner` is a one-process cluster: `Sharding` with no-op runner transport and SQL message storage. One Durable Object is one process, so that's the right size.
- Speaker note on the other engine from Lecture 4 slide 9: `CloudflareWorkflowEngine` gives every execution its own Durable Object. The activities would then run outside `WorkshopObject`, reach `WorkshopRoom` over RPC, and need a new package and four new Durable Object classes. It's a good design for a fleet of workflows and too big a move for 20 minutes. See [Decisions](#decisions).

**Visual options:**

1. **The plugboard, finished.** `Dur09v1EnginePlugboard` as Lecture 4 left it, with `layerMemory` plugged in and the dashed persisted cable waiting. Click 1: `layerMemory` unplugs. Click 2: the persisted plug goes in, labelled `ClusterWorkflowEngine.layer` over `SingleRunner.layer`, and its cable runs down into the `SqlClient` socket that `WorkshopRoom` already uses. Click 3: a diff-stat badge, `TimedPoll.ts 0 lines`.
2. **The diff.** A magic-move of the layer block in `WorkshopObject.ts`, from `Layer.provide(WorkflowEngine.layerMemory)` to the five-line cluster block. The `SqliteClient.layer({ storage: state.raw.storage })` line below stays highlighted in both frames.
3. **Layer stack.** Lecture 4 slide 9's unused option 2: `PollTimer` → `TimedPoll` → `WorkflowEngine` → storage as stacked bars. The bottom bar changes from "isolate memory" to "Durable Object SQLite" while the bars above don't move.

**Recommended:** 1, with 2's code as the last click if there's room. The room saw this plugboard 25 minutes ago with the dashed cable labelled for this lecture, so plugging it in is the payoff.

**Chosen:** 3, built as `pages/runtime/02-swap-engine.md` with `Rt02v3LayerStack`.

#### 3. The journal is rows next to your Polls

**Message:** the engine writes each finished step, and the durable sleep, as a row in `cluster_messages`, in the same SQLite file as the `polls` table.

- One run in the spike wrote these rows for its execution id, in order: `run` (the payload), `activity` `ActivatePoll`, a `run` to entity type `Workflow/-/DurableClock` named `TimeLimit` with a `deliver_at`, `deferred` `DurableClock/TimeLimit` when the clock fired, then `ClosePoll`, `SnapshotResults`, `DeliverResults` attempt 1, the retry's `Activity.retry/DeliverResults/1` sleep, and `DeliverResults` attempt 2. Results go in `cluster_replies`.
- These are the journal rows from Lecture 4 slide 4, now real. The `entity_id` is the execution id: `d91da054…` for Poll 42.
- Every message row also stores `trace_id` and `span_id`, which is how the receiver's spans still join the run's trace.
- `SqlMessageStorage` creates its tables (`cluster_messages`, `cluster_replies`, `cluster_migrations`) on first use. They sit next to `polls`, `responses` and the app's `effect_sql_migrations`.

**Visual options:**

1. **Slide 4's journal, made of rows.** Lecture 4's `Dur04v1Journal` journal on the left. Click 1: each journal row turns into its `cluster_messages` row (`tag`, `entity_type`, the start of `payload`), keyed by `d91da054…`. Click 2: the `TimeLimit` row's `deliver_at` lights up. Click 3: the table list of the same file appears beside it, with `polls` and `cluster_messages` side by side.
2. **The query.** A terminal running `select tag, entity_type, deliver_at, payload from cluster_messages where entity_id = 'd91da054…'` against the object's `.sqlite` file under `apps/workshop/.alchemy/local/`, with one row revealed per click.
3. **The file.** One `.sqlite` file drawn as a box with its tables as labelled drawers: app tables on the left, `cluster_*` on the right. Click 1 opens `cluster_messages` and shows the run's rows.

**Recommended:** 1. It turns the abstract journal the room already understands into rows they can open themselves in the bonus.

**Chosen:** 2, retitled "Every step is a row in SQLite", built as `pages/runtime/03-journal-rows.md` with `Rt03v2Query`. The footer (row count, `cluster_replies`, `trace_id` and `span_id`, same file as `polls`) moved to the speaker notes, to say out loud.

#### 4. Something has to wake the object

**Message:** a clock row only matters if something reads it. On a Durable Object nothing runs until a request or an alarm arrives, so the object keeps one alarm set for the next thing that's due.

- After `state.abort()` the rows are safe and nothing runs. Measured in the spike: with no alarm, a 10-second Timed Poll was still active 47 seconds after it started. The first request to the object rebuilt `Sharding`, which found the due clock and closed the Poll about a second later.
- Waking the object rebuilds the services, and `Sharding` resumes what's due. Measured with a plain alarm at the time limit plus 500 ms: alarm at 11.5 s, results stored at 11.7 s, retry skipped at 13.8 s, with no other request.
- A Durable Object has one alarm, and Timed Polls overlap. The starter does what Effect's `CloudflareCluster` does in `entityRuntime.ts`: starting a poll only moves the alarm earlier (`armAlarm`), and the alarm handler waits until nothing in `cluster_messages` is due, then re-arms from what's still unprocessed (`nextAlarmAt`): the earliest `deliver_at`, or a heartbeat while rows are in flight. With nothing left, it deletes the alarm.
- Measured: Poll A for 20 s, Poll B for 8 s started 2 s later, eviction at 5 s, no requests after that. B stored at 11.7 s, A at 21.7 s, then the alarm deleted itself.
- One setting to know: `entityMessagePollInterval` defaults to 10 seconds, and that's how often `Sharding` checks storage for due messages. With the default, a 10-second run took 22 seconds. `ClusterEngine.layer` sets it to `"1 second"`, and the same run took 12.5 seconds.
- Tie back to Lecture 4 slide 3: the alarm is the one piece of the hand-written checklist that's left. The starter ships it, because it's platform plumbing and not the lesson.

**Visual options:**

1. **Slide 7's strips, with the token on the shelf.** The same lane as slide 1, now with `TimeLimit` on the storage shelf. Click 1: the eviction cuts the process strip and the row stays. Click 2: a grey gap labelled "no request, nothing runs". Click 3: an alarm pin on the shelf at 10.5 s starts a new process strip, which reads the row, replays `ActivatePoll` from the journal, and runs close, snapshot and deliver.
2. **Measured timelines.** Horizontal bars from the spike. Without an alarm: start at 0, evict at 5 s, nothing until a request at 47 s, closed at 48 s. With one alarm and two overlapping polls: evict at 5 s, alarm and B stored at 11.7 s, a heartbeat at 16.8 s, alarm and A stored at 21.7 s, alarm deleted.
3. **The alarm rule.** Three short lines beside a clock face: "start: only move it earlier", "fire: wait for what's due", "after: re-arm from what's left". Each line links to the function in Effect's `entityRuntime.ts` it copies.

**Recommended:** 1, with 2's measured times as captions on clicks 2 and 3. Put 3's rule in the notes for anyone who asks about overlapping polls.

**Chosen:** none of the three. Rebuilt as `pages/runtime/04-wake-object.md` with `Rt04Wake`: two lanes with the same eviction at 5 s, each a process track over a storage track holding the `TimeLimit` row, and no outcome text. Click 0 shows the no-alarm lane; click 1 drops the eviction line and sweeps "nothing runs" across; click 2 slides in the alarm lane, already cut; click 3 pops the alarm with a pulse and brings in replay, close, snapshot and deliver one after another. The measured times, the alarm rule, overlapping polls, the poll interval, and how clusters outside Cloudflare wake suspended workflows (always-running runners polling storage for due messages, shard failover after `shardLockExpiration`) are in the speaker notes.

### Part C: the checks

#### 5. Prove it with a restart test

**Cut** on review: the slide isn't needed. The restart test stays in Exercise 4, where participants turn it green, and slide 4's notes now hand off to slide 6.

**Message:** the engine is a layer, so a test can build it, throw it away mid-wait and build it again on the same SQLite, which is an eviction in under 100 ms.

- The edges (SQLite, `WorkshopRoom`, the recording sink, `TestWebCrypto`) are built once for the test. The engine and `TimedPoll.layer` are built in a `Scope` with `Layer.buildWithScope`.
- Start the run with `TimedPoll.execute(payload, { discard: true })`, wait for `Suspended`, close the scope, move the `TestClock` past the time limit, build the engine again, and poll until `Complete`. Assert the Poll is closed and `DeliveredResults` has one entry.
- Measured: it passes in 95 ms on `ClusterWorkflowEngine` over in-memory SQLite. The same test on `layerMemory` finds no run after the rebuild, which is the point of the control.
- The rest of the unit tests stay on `layerMemory`. Swapping every test to the cluster engine made four unrelated 24-hour tests time out and the `PollNotFound` test hang. Pick the engine per test, like any other seam.

**Visual options:**

1. **The test, in three phases.** The test body with three highlighted blocks: build and suspend, close the scope, rebuild and finish. Click 1: the vitest line `✓ restart: close the engine mid-wait, rebuild, finish once 95ms`. Click 2: the same test on `layerMemory`, red, with `None` and `active`.
2. **Two boards, one socket.** The plugboard drawn twice. The first board is unplugged mid-wait and fades. The second board plugs into the same `SqlClient` socket, and the run finishes with `delivered: 1`.
3. **The scrubber with a cut.** Lecture 2's `TestClock` scrubber: it runs to the suspension, a scope bracket closes, a new bracket opens, then the scrubber jumps 10 seconds and the delivery count goes to 1.

**Recommended:** 1. Participants run this exact test in Exercise 4, so the slide should look like the file.

#### 6. What the telemetry says now

**Message:** the Exercise 2 rule that caught the lost run, `started = closed + failed`, now holds under `--evict`, and the evicted run's trace picks up where it stopped.

- Measured in the spike after six runs, four of them evicted: `started 6`, `closed 6`, `failed 0`, and `received 6`. Both rules hold.
- `pnpm timed-poll --new-poll --evict` prints `Poll N closed.` In Exercise 3 it printed `still active`.
- The trace of a normal run is the Exercise 3 tree: `PollTimer.run`, `TimedPoll.execute`, `ActivatePoll`, `WorkflowEngine.scheduleClock`, the resumed run under `WorkflowEngine.deferredDone`, two `DeliverResults` attempts and the receiver's spans. New on this engine: `Workflow/TimedPoll.client.run` spans while the caller waits for its reply.
- The trace of an evicted run keeps its trace id: the resumed run after the alarm lands in the original trace. The root (`PollTimer.run` and `TimedPoll.execute`) is missing, because it was still open when the isolate died, so Tempo shows the rest with a missing parent. The spans from before the eviction are there only if the 5-second periodic export ran before the eviction at 5 seconds: one of three spike runs had them.
- That needs one line in `WorkshopObject.ts` (see [Decisions](#decisions)): without it, none of the engine's spans reach the backend.
- A resumed run's `closed` count is exported with a later event, so query after one more request.

**Visual options:**

1. **Before and after counters.** Two rows of counter tiles. Exercise 3 under `--evict`: `started` one above `closed + failed`, in red. Click 1: Exercise 4, the tiles equal, in green, with the script's `Poll N closed.` underneath.
2. **Agent loop, revisited.** Lecture 4's `Dur11v3AgentLoop`, filled from the spike: the counters, then the evicted run's trace with a dashed gap where the root would be and the eviction marked between the first `Workflow/TimedPoll.run` and the resumed one, then the alarm, store and skip log lines.
3. **One trace, two isolates.** Only the evicted run's waterfall, coloured by isolate: the spans before the eviction in one colour, the resumed run in another, the missing root as a dashed outline.

**Recommended:** 2. It's the agent loop the room has used since Exercise 2, and the evicted trace is the strongest proof that the run survived. If time is short, 1 alone.

**Chosen:** 3, built as `pages/runtime/06-telemetry-now.md` with `Rt06v3TwoIsolates`. On screen: the waterfall, the dashed root with no text, and two labels, "Isolate 1 evicted" and "Isolate 2", in one column beside their rows. The export timing, the trace-id explanation and the counters are in the speaker notes.

### 7. Exercise 4: kickoff and instructions

Same structure as Exercises 1 to 3: a kickoff hero, an instructions slide that points at the handout (`docs/workshops/afternoon/exercises/4-cluster.md`), and a discussion slide with the handout's four questions, each revealing its answer on click, that hands over to the closing at 17:20. Built as `pages/runtime/07-exercise-4.md`.

## Exercise 4: how the lecture feeds it

### Rules telemetry should confirm

- `started = closed + failed` after `pnpm timed-poll --new-poll --evict`. In Exercise 3 the same command left `started > closed + failed`.
- `received = closed` still holds: `workshop_webhook_received_total` equals `workshop_timed_polls_closed_total`.
- The receiver's logs show one store and one skip per run, evicted runs included, and the `WorkshopObject` alarm line before them on an evicted run.
- `pnpm timed-poll --new-poll --evict` prints `Poll N closed.`
- A normal run's trace has the full workflow tree under `PollTimer.run`, as in Exercise 3.
- An evicted run's trace keeps its trace id: the resumed run lands in it, with the root missing. Find it from the `trace_id` on the run's `Webhook stored Poll N` log line.

Query the counters after one more request to the app, because a resumed run's counters are exported with a later event.

### Names

| What                    | Name                                                                                                                            | Notes                                                                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engine layer            | `ClusterWorkflowEngine.layer`                                                                                                   | From `effect/cluster`. Needs `Sharding` and `MessageStorage`                                                                                             |
| One-process cluster     | `SingleRunner.layer({ runnerStorage: "memory" })`                                                                               | Provides `Sharding`, `Runners` and `MessageStorage`. Needs `SqlClient` and `Digest`. Fails with `ConfigError`, so the engine layer ends in `Layer.orDie` |
| Digest                  | `Digest.layerWebCrypto`                                                                                                         | From `effect/crypto`. Hashes over-length message keys                                                                                                    |
| Poll interval           | `shardingConfig: { entityMessagePollInterval: "1 second" }`                                                                     | In `ClusterEngine.layer`, so the tests use it too. The default is 10 seconds                                                                             |
| Engine module           | `apps/workshop/src/server/ClusterEngine.ts`, exporting `layer`                                                                  | The engine layer, shared by `WorkshopObject.ts` and the tests                                                                                            |
| Alarm module            | `apps/workshop/src/server/WakeAlarm.ts`: `make(storage)` returns `armBy`, `rearm` and `onAlarm`                                 | Logs `WorkshopObject alarm: resuming due workflows` each time it fires                                                                                   |
| Instance telemetry      | `Alchemy.Telemetry.provideProcessTelemetry()`                                                                                   | Wraps the instance's `Layer.buildWithScope` in `WorkshopObject.ts`, with `Scope.provide(instanceScope)`                                                  |
| Alarm handler           | `alarm` on `WorkshopObjectShape`, typed `Cloudflare.DurableObjectShape["alarm"]`                                                | Optional. Alchemy dispatches it as a lifecycle handler, never over RPC                                                                                   |
| Restart test            | `"a restart mid-wait finishes the run once"` in `test/TimedPoll.test.ts`                                                        | The spike's restart test                                                                                                                                 |
| Eviction test (renamed) | `"evicting keeps a running Timed Poll, which closes on time"` in `TimedPolls.test.ts`                                           | Was `"evicting drops a running Timed Poll, which never closes"`                                                                                          |
| Tables                  | `cluster_messages`, `cluster_replies`, `cluster_migrations`                                                                     | Created by `SqlMessageStorage` in the Durable Object's SQLite                                                                                            |
| Entity types            | `Workflow/TimedPoll`, `Workflow/-/DurableClock`                                                                                 | `entity_id` is the execution id, `d91da054…` for Poll 42                                                                                                 |
| Client span             | `Workflow/TimedPoll.client.run`                                                                                                 | Repeats under `TimedPoll.execute` while the caller waits for the reply                                                                                   |
| Kept from Exercise 3    | `TimedPoll`, `ActivatePoll`, `ClosePoll`, `SnapshotResults`, `DeliverResults`, `TimeLimit`, `idempotencyKey`, `Idempotency-Key` | Unchanged, because `TimedPoll.ts` is unchanged                                                                                                           |
| Kept from Exercise 2    | `workshop.timed_polls.started`, `.closed`, `.failed`, `workshop.webhook.received`                                               | Same Prometheus names                                                                                                                                    |

### The starter adds

`exercise/4-cluster` on top of `exercise/3-workflow-solution`, as built:

- `src/server/ClusterEngine.ts` with a placeholder `layer` and a TODO, typed `Layer.Layer<WorkflowEngine, never, SqlClient>`.
- `src/server/WakeAlarm.ts`, the wake-up alarm, modelled on Effect's `CloudflareCluster`: `armBy` only moves the alarm earlier, and `onAlarm` logs, waits until nothing in `cluster_messages` is due, then re-arms from the unprocessed rows or deletes the alarm. A missing `cluster_messages` table counts as nothing pending. In `WorkshopObject.ts`, `startTimedPoll` arms it for the time limit plus 500 ms, the `alarm` handler runs `onAlarm`, and `WorkshopObjectShape` gets an optional `alarm` typed `Cloudflare.DurableObjectShape["alarm"]`. Platform plumbing, not the lesson; slide 4 explains it.
- `Alchemy.Telemetry.provideProcessTelemetry()` around the instance's `Layer.buildWithScope`, so the engine's fibers export their spans. Harmless on `layerMemory`.
- `TimedPollsLayer` accepts a timers layer that needs `SqlClient`. Its current type, `Layer.Layer<PollTimer, E, WorkshopRoom | ResultsSink>`, rejects the cluster engine.
- A `workflowEngine` option on `TestApp`, defaulting to `WorkflowEngine.layerMemory`.
- Two red tests that name the gap, like Exercise 1's starter: the restart test in `test/TimedPoll.test.ts`, written in full against `ClusterEngine.layer`, and the eviction test in `test/TimedPolls.test.ts`, renamed, built with `workflowEngine: ClusterEngine.layer`, and expecting `closed`. Both fail while the placeholder is in place. The restart test's poll loop is bounded, so it fails fast on `layerMemory` instead of hanging.

### Participants, in order

1. **Write the engine layer** (slide 2). Implement `layer` in `ClusterEngine.ts` from `ClusterWorkflowEngine.layer`, `SingleRunner.layer({ runnerStorage: "memory", shardingConfig: { entityMessagePollInterval: "1 second" } })` and `Digest.layerWebCrypto`, ending in `Layer.orDie`. Done when `pnpm check` passes and `pnpm --filter @workshop/app test PollTimer TimedPoll` shows 21 passed.
2. **Plug it into the Durable Object** (slides 2 and 4). In `WorkshopObject.ts`, replace `Layer.provide(WorkflowEngine.layerMemory)` with `Layer.provide(ClusterEngine.layer)`. Leave `TimedPoll.ts` alone. Done when `pnpm check` and `pnpm test` pass (287 in `@workshop/app`), and `git diff --stat` shows no change to `TimedPoll.ts`.
3. **Check it under `pnpm dev`** (slides 4 and 6). Run `pnpm timed-poll --new-poll`, then `pnpm timed-poll --new-poll --evict`. Done when the evicted run prints `Poll N closed.`, the counters show `started = closed + failed` and `received = closed`, the logs show the alarm line, then one store and one skip, and the evicted run's trace holds both halves of the run.
4. **Bonus: read the journal** (slide 3). Open the object's `.sqlite` file under `apps/workshop/.alchemy/local/` and list the `cluster_messages` rows for one execution id. Be ready to say which row the alarm made the engine act on, and why the unit tests still run on `layerMemory`.

## Decisions

Settled on 2026-12-06 with throwaway spikes on `exercise/3-workflow-solution` in a scratch worktree, on `effect` 4.2.0 and `alchemy` 2.0.0-beta.87, then reviewed with Max. The worktree and its files were deleted afterwards.

### The engine: `ClusterWorkflowEngine` on `SingleRunner`, over the Durable Object's SQLite

| Option                                                                                     | `alchemy.run.ts` and `WorkshopObject.ts`                                                                                                                                                                                                                                                                                                                       | `--evict` under `pnpm dev`                                                                                                                                                                                                                         | Tests                                                                                                                                                                                                    | Stability                                                       | Risk for 20 minutes                                                                            |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **`ClusterWorkflowEngine` on `SingleRunner`, `SqlClient` = the object's storage** (chosen) | `alchemy.run.ts`: no change. `WorkshopObject.ts`: one layer swapped (with `Layer.orDie`), plus the alarm.                                                                                                                                                                                                                                                      | Survives with the alarm (measured). Without it, the run waits for the next request (measured).                                                                                                                                                     | In-process on `@effect/sql-sqlite-node`. `TestClock` drives it, the existing `suspended` helper works, and the restart test passes in 95 ms (measured).                                                  | `unstable`, the same marker as `WorkflowEngine` and `Workflow`. | Low. One new file and a few lines; the alarm and telemetry come with the starter.              |
| **`CloudflareWorkflowEngine`, through `AlchemyCloudflareCluster.make` in `Worker.ts`**     | `alchemy.run.ts`: no change; `make` registers the four Durable Object classes from the Worker's init. New dependency `@effect/platform-cloudflare` 4.2.0, not in the catalog. Activities run in a `ClusterWorkflow` object per execution, so `TimedPoll.layer` needs a `WorkshopRoom` that forwards over RPC, and `WorkshopObject` needs the workflow binding. | Unverified here. Upstream's miniflare test "wakes a durable clock through the workflow alarm across an isolate restart" covers the mechanism. `--evict` aborts `WorkshopObject`, which no longer holds the run, so the check means something else. | Not in-process. The engine needs a `DurableObjectNamespace`; Effect's own unit tests use a fake SQL store and unexported `internal/*` modules, and the integration tests bundle a worker into miniflare. | `experimental` since 4.1.3.                                     | High. New package, new objects, a cross-object `WorkshopRoom`, and no in-process restart test. |
| **`CloudflareWorkflowEngine.layer({ workflowNamespace })` on its own**                     | As above, and you declare the workflow Durable Object class yourself (`CloudflareDurableObjectPrograms.makeClusterWorkflowProgram`).                                                                                                                                                                                                                           | Unverified.                                                                                                                                                                                                                                        | As above.                                                                                                                                                                                                | `experimental` since 4.1.3.                                     | Highest.                                                                                       |
| **`ClusterWorkflowEngine` on `CloudflareCluster`**                                         | Not buildable. `CloudflareCluster.layer` provides `Sharding`, `WorkflowEngine` (it's `CloudflareWorkflowEngine`) and `PersistedQueueFactory`, and no `MessageStorage`. `ClusterWorkflowEngine.layer` needs `Sharding \| MessageStorage`.                                                                                                                       | n/a                                                                                                                                                                                                                                                | n/a                                                                                                                                                                                                      | n/a                                                             | n/a                                                                                            |

- Why: it's the only option where the change is one engine layer inside the object that already runs the Timed Poll. Its journal sits in storage the object already owns, the restart test runs in-process, and the README's "swap its in-memory engine for an `@effect/cluster` runtime layer" holds word for word.
- What we give up: the Durable-Object-per-execution design that suits many long workflows, and an engine that arms its own alarm. Both are a speaker note on slide 2.
- Correction to the brief: "ClusterWorkflowEngine on CloudflareCluster" is not a combination the source supports. On Cloudflare, "Effect Cluster" means `CloudflareCluster`, and its workflow engine is `CloudflareWorkflowEngine`.
- Max ruled `CloudflareWorkflowEngine` out on its own grounds: it can't be exercised in the local loop the workshop teaches, and we won't be testing in production.

### Runner storage is in memory, message storage is SQL

- `SingleRunner.layer({ runnerStorage: "memory" })`. One object is one runner, so there are no shard locks to share. On every wake the runner takes all shards again and reads due messages from `cluster_messages`. That's how the evicted run resumed in the spike.
- Not tried: the default `runnerStorage: "sql"` on the Durable Object's SQLite.

### The alarm is the starter's job, and it follows `CloudflareCluster`

- Measured without an alarm: a 10-second run, evicted at 5 seconds, was still active at 47 seconds, when the first request arrived, and closed about a second after it.
- Measured with a plain alarm: alarm at 11.5 s, results stored at 11.7 s, retry skipped at 13.8 s, no other request. Two runs through `pnpm timed-poll --new-poll --evict` both printed `Poll N closed.`
- One alarm, many polls. A plain `setAlarm` on start lets a later, shorter poll replace an earlier poll's wake-up (by reasoning; not run). Effect's `CloudflareCluster` keeps one alarm per object derived from stored state (`armAlarm`, `nextAlarmAt` and `rearm` in `platform/cloudflare/src/internal/entityStorage.ts` and `entityRuntime.ts`): hot paths only move it earlier, the alarm awaits its replays, and an `ensuring` re-arms from the unprocessed rows. The starter copies that against `SqlMessageStorage`'s `cluster_messages` (`processed = 0`, `MIN(deliver_at)`, a 5-second heartbeat while rows without a `deliver_at` are unprocessed). Measured with two overlapping polls and an eviction: both closed on time and the alarm deleted itself.
- What it reads: `cluster_messages`, chosen over a table of our own. It couples the starter to an internal table of an `unstable` module, which is what Effect's own Cloudflare runtime does with its tables. A version bump that renames the columns would break the alarm, not the workflow.
- Typing: `WorkshopObject.make` must return exactly `WorkshopObjectShape`, the type the Worker's stub is built from, so `alarm` failed with `'alarm' does not exist in type 'WorkshopObjectShape'`. Chosen: an optional `readonly alarm?: Cloudflare.DurableObjectShape["alarm"]` on the shape. Type-checked and linted in the spike. The cost is that the stub's type lists an `alarm` the Worker can't call, since Alchemy's bridge treats `alarm` as a reserved lifecycle name (`RESERVED_DURABLE_OBJECT_HANDLERS`). Rejected: a cast (a type hole the lint rules flag) and waiting for Alchemy to split the RPC shape from lifecycle handlers.
- Rejected: letting participants write it (plumbing, not the lesson).

### `entityMessagePollInterval` is 1 second, in `ClusterEngine.layer`

- With the default 10 seconds, `Sharding` found the due clock up to 10 seconds late: a 10-second run took 22.2 seconds. With `"1 second"`, the same run took 12.5 seconds, inside `pnpm timed-poll`'s 5 seconds of slack.
- It lives in `ClusterEngine.layer`, so the tests use it too. The built branches pass with it: 287 in `@workshop/app`.

### Unit tests stay on `layerMemory`

- Swapping every test to the cluster engine in the spike: four tests that move the clock 24 hours through `TestApp` timed out (`Joining`, `PresenterTokens`, two in `Telemetry`), because `Sharding`'s background loops run on every interval the jump crosses. The `PollNotFound` test in `PollTimer.test.ts` hung, because the caller waits for its reply on the clock and that test never moves it. One `TestClock.adjust("100 millis")` settled it.
- With the cluster engine only in the Timed Polls tests and `TimedPoll.test.ts`, 288 of 289 tests passed. The one failure was the eviction test, which now saw `closed` where it expected `active`. Exercise 4 flips that assertion.
- So the persisted engine goes where it's the subject: the restart test and the eviction test. That's Lecture 2's seam idea again.

### The restart test

- Spike 1: TimedPoll on `ClusterWorkflowEngine.layer` and `SingleRunner.layer({ runnerStorage: "memory" })` over `SqliteClient.layer({ filename: ":memory:" })` from `@effect/sql-sqlite-node`, with `TestWebCrypto` and `RecordingResultsSink`.
- A plain run: suspended after three polls of `TimedPoll.poll`, complete straight after `TestClock.adjust("10 seconds")`, one delivery, 275 ms.
- The restart: edges built once for the test, the engine and `TimedPoll.layer` in a `Scope` via `Layer.buildWithScope`, started with `{ discard: true }`. Closing the scope finished without moving the clock. After `TestClock.adjust("10 seconds")` and a rebuild on the same SQLite, the run was `Complete` after one 1-second step: Poll closed, one delivery, 95 ms.
- Control: the same steps on `layerMemory` gave `None` from `TimedPoll.poll` after the rebuild, Poll `active`, no delivery.

### The engine's spans need exporters that outlive an event

- Without a fix, metrics and logs worked and the trace didn't: `PollTimer.run` → `TimedPoll.execute` showed ten or more `Workflow/TimedPoll.client.run` polls on a backoff (0, 0.3, 0.6, 1.1, 1.7, 2.7, 4.2, 6.5, 10 s…) and the receiver's spans, with no `ActivatePoll`, `DeliverResults` or `WorkflowEngine.*` span.
- Cause: Alchemy builds the OTLP exporters once per event (fetch, RPC call, alarm) into that event's scope (`buildEventTelemetry` in `.repos/alchemy-effect/packages/alchemy/src/TelemetryRuntime.ts`). The object's activation, where `Layer.buildWithScope` builds `Sharding`, runs outside any event's telemetry, so `Sharding`'s fibers get Effect's default tracer, which records span ids and exports nothing. Layer order doesn't help, because there is no long-lived exporter to put outermost. Checked: making `startTimedPoll` the first request after an eviction, so one event both built the engine and held the run open, still exported none of the engine's spans.
- Fix: wrap the instance build in `Alchemy.Telemetry.provideProcessTelemetry()` with `Scope.provide(instanceScope)`. It builds the bound OTLP exporters once, with periodic export intervals, for the life of the instance. Measured under `pnpm dev`: the full workflow tree arrived for a normal run, `Migrator.run` and SQL spans from the build arrived too, and metrics weren't doubled (one series per isolate).
- Alchemy documents `provideProcessTelemetry` for server processes and says `workerd` pins I/O to the event. In a Durable Object under `pnpm dev` it exported fine, as did the workflow's own webhook `fetch` from `Sharding`'s fibers. Deployed behaviour isn't part of the workshop, so it wasn't checked.
- The evicted run: the resumed spans land in the original trace id, because the message rows store `trace_id` and `span_id`. The pre-eviction spans arrive only if the 5-second periodic export ran before the eviction, which `--evict` sends at 5 seconds: one of three runs had them. The open root is always lost.
- Rejected: `CloudflareTracer` from `@effect/platform-cloudflare`, which records spans in Cloudflare's own tracing, not our local OTLP stack.

### `ClusterEngine.ts` holds the engine layer

- One module exporting `layer`: `ClusterWorkflowEngine.layer` over `SingleRunner.layer({ runnerStorage: "memory" })` and `Digest.layerWebCrypto`, ending in `Layer.orDie`. `WorkshopObject.ts`, the restart test and the eviction test share it, and `TimedPoll.ts` stays untouched. The name says which implementation it is, matching the lecture's "swap in Effect Cluster".
- Rejected: `WorkflowEngineLayer.ts` (names what it provides, not which engine), and building it inline in `WorkshopObject.ts` with each test composing its own copy.

### The restart test ships written and red

- The starter has the restart test in full and the eviction test flipped, both against `ClusterEngine.layer`'s placeholder, so they fail until participants build the engine. Same move as Exercise 1, where the missing `PollTimer.layer` was the red test.
- Rejected: participants writing it (scopes and layer builds eat the 20 minutes), and keeping it only in the solution (the room should see it go green).

### Timing

- On 2026-12-06 a general-purpose agent took the starter (`exercise/4-cluster`, with the handout copied in) and worked through it with no access to the solution. Before you start to the end of Step 3 took 3 minutes 22 seconds: Step 1 in 16 seconds, Step 2 in 22 seconds, Step 3 (`pnpm dev`, both `pnpm timed-poll` runs and the telemetry checks) in 92 seconds. It finished with `Poll N closed.` on both runs, `started = closed + failed`, `received = closed`, the evicted run's resumed spans in its original trace, and 287 tests passing.
- What that means: the code is small, and the TODO plus the Names table give the answer. Most of a participant's 10 minutes of building will go on reading the handout, prompting, waiting for `pnpm dev` and looking at the trace, not on the agent. This is the last exercise before the closing, so slack is welcome. If the room finishes early, the bonus (read the journal rows, explain `WakeAlarm.ts`) fills it.
- The agent found three gaps in the handout, all fixed: the handout file wasn't formatted, the counters include earlier exercises' runs (so check equality, not totals), and an evicted run's trace id has to come from its `Webhook stored` log line.

### No slide compares the engines

- Ten minutes fits one engine. The comparison is slide 2's speaker note and the table above.

## Open questions to settle before building slides

- [x] **Activity spans under `pnpm dev`.** Settled: `Alchemy.Telemetry.provideProcessTelemetry()` around the instance build. See [the engine's spans](#the-engines-spans-need-exporters-that-outlive-an-event).
- [x] **How the alarm type-checks.** Settled with Max: an optional `alarm` on `WorkshopObjectShape`.
- [x] **Overlapping Timed Polls and one alarm.** Settled: the `CloudflareCluster` pattern, re-armed from `cluster_messages`. Measured with two overlapping polls and an eviction.
- [x] **The trace of an evicted run.** Settled: one trace id across the eviction, root missing.
- [x] **`entityMessagePollInterval`.** Settled: `"1 second"` in `WorkshopObject.ts`, defaults in the tests, which passed in the spike.
- [x] **The red restart test.** Settled with Max: written and red on the starter, with a bounded poll loop.
- [x] **Module name.** Settled with Max: `ClusterEngine.ts`.
- [x] **Deployed behaviour.** Dropped: the workshop runs under `pnpm dev`.
- [x] **Lecture 4 slide 7's notes.** Fixed: the notes and the Lecture 4 outline now say the clock is a stored row and the alarm wakes the object to read it.
- [x] **Other names.** Settled with Max: `exercise/4-cluster`, `exercise/4-cluster-solution`, `exercises/4-cluster.md` and the two test names, as built and listed in [branches.md](../branches.md).
- [x] **Timing.** Settled: an agent finished Steps 1 to 3 in 3 minutes 22 seconds. See [Timing](#timing).
- [x] **Cloudflare engine claims.** Closed: Max ruled the engine out, so its unverified rows stay as they are.
