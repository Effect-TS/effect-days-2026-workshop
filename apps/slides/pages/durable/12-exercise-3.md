```yaml
class: hero
```

<div class="eyebrow">Block 2 · Exercise 3</div>
<h1>Make it a <span class="brand">workflow</span></h1>
<p class="welcome-sub">Rewrite the Timed Poll as a Workflow, then check the trace</p>
<div class="welcome-meta">
  <span class="tag brand">Exercise</span>
</div>

<!--
- Four steps in order
  - Write `TimedPoll.layer` with activities, a durable sleep, and an idempotency key
  - Route `PollTimer.run` through `TimedPoll.execute` on `WorkflowEngine.layerMemory`
  - Implement the two `it.todo` tests in `test/TimedPoll.test.ts`
  - Run `pnpm timed-poll --new-poll` and verify replay and dedup in telemetry
- Starter branch `exercise/3-workflow` sits on top of `exercise/2-telemetry-solution`
  - Includes `TimedPoll` declared in `src/server/TimedPoll.ts`, `DevWebhook` dedup on `Idempotency-Key`, `ResultsSink.deliver` accepting `{ idempotencyKey }`, and two `it.todo` tests
- Set expectations: `pnpm timed-poll --new-poll --evict` still loses the run here
  - `WorkflowEngine.layerMemory` keeps its journal inside the isolate; Exercise 4 swaps in Effect Cluster
- Timing: 20 minutes total, about 15 to build and 5 to compare
  - Steer your coding agent with `AGENTS.md`, the handout, `pnpm check`, and `pnpm test`

→ Here's where to start.
-->

---

```yaml
class: code
```

<div class="eyebrow">Exercise 3</div>

# Instructions

<div class="ex-start">
<ol class="ex-steps">
  <li>
    <b>Write the workflow body</b>
    <span class="mono">src/server/TimedPoll.ts</span>
  </li>
  <li>
    <b>Route <code>PollTimer.run</code> through it</b>
    <span class="mono">src/server/PollTimer.ts, WorkshopObject.ts</span>
  </li>
  <li>
    <b>Write the two <code>it.todo</code> tests</b>
    <span class="mono">test/TimedPoll.test.ts</span>
  </li>
  <li>
    <b>Check it in telemetry</b>
    <span class="mono">pnpm timed-poll --new-poll, then --evict</span>
  </li>
</ol>
<div class="ex-term">

```bash
git switch exercise/3-workflow
pnpm dev
```

<div class="ex-given">
  <p>Everything else is in the handout:</p>
  <ul>
    <li><code>docs/workshops/afternoon/exercises/3-workflow.md</code></li>
    <li>What's already there, the activity names, and what "done" means</li>
    <li>The <code>TestClock</code> gotcha, <code>gcx</code> queries, and bonus</li>
  </ul>
</div>
</div>
</div>

<!--
- Switch to `exercise/3-workflow` and start `pnpm dev` (brings up the app and local Grafana stack for step 4)
  - Point agents at `docs/workshops/afternoon/exercises/3-workflow.md` and `.repos/effect/packages/effect/src/workflow/`
- Step 1: implement `TimedPoll.layer` in `src/server/TimedPoll.ts` via `TimedPoll.toLayer`
  - Activities: `ActivatePoll`, `ClosePoll`, `SnapshotResults` (`success: ResultsSnapshot`), and `DeliverResults`
  - Sleep: `DurableClock.sleep({ name: "TimeLimit", duration, inMemoryThreshold: 0 })`
  - Gotcha: without `inMemoryThreshold: 0`, sleeps of 60 seconds or less stay in memory and skip suspend and replay
  - In `DeliverResults`: read `Activity.idempotencyKey("DeliverResults")` (no `includeAttempt: true`), pass it to `sink.deliver`, annotate the span with `Effect.annotateCurrentSpan({ idempotencyKey })`
  - Retry `DeliverResults` with `Activity.retry({ schedule: Schedule.exponential("1 second"), times: 3 })`
  - Keep all five Exercise 2 metrics (`started` inside `ActivatePoll` or outside replay so replay doesn't double-count)
  - Done when `pnpm check` passes
- Step 2: route `PollTimer.run` through `TimedPoll.execute`
  - Keep `PollTimer.run`'s signature; provide `TimedPoll.layer` and `WorkflowEngine.layerMemory` in `test/PollTimer.test.ts`, `WorkshopObject.ts`, and `test/TestApp.ts`
  - `TestClock` gotcha: the execution id is hashed with WebCrypto, a real promise the `TestClock` can't drive. Fork the run, `yield* suspended(...)` (on the starter in `test/Suspended.ts`), then `TestClock.adjust`
  - Adjusting right after `Effect.forkChild` moves the clock too early and hangs
  - Done when the `PollTimer` tests pass with their logic unchanged: one `suspended` line before the first `TestClock.adjust` in each test
- Step 3: fill in both `it.todo` tests in `test/TimedPoll.test.ts`
  - `"two starts for one Poll give one execution"`
  - `"every delivery attempt carries the same Idempotency-Key"`
  - Done when `pnpm test` passes with 0 todo
- Step 4: verify in telemetry under `pnpm dev`
  - Run `pnpm timed-poll --new-poll` a few times; confirm `received = closed`
  - `--new-poll` matters: the key is the Poll id, so a rerun on the same Poll attaches to the finished run and does nothing
  - Query a trace by `executionId`: `PollTimer.run` at the root with `TimedPoll.execute` under it, `WorkflowEngine.scheduleClock` for `TimeLimit`, resumed run under `WorkflowEngine.deferredDone` with `0 ms` replayed `ActivatePoll`, and two sibling `DeliverResults` spans with the same key
  - Check receiver logs: one store and one skip
  - Run `pnpm timed-poll --new-poll --evict`: Poll stays active and `started > closed + failed`, expected on `layerMemory`
- Bonus: explain from the trace why `--evict` still drops the run and which layer changes next
- Stuck: compare against `exercise/3-workflow-solution` after trying

→ Five minutes left: compare what the workflow and the trace showed.
-->

---

```yaml
class: code
```

<div class="eyebrow">Exercise 3</div>

# Discussion

<div class="ex-discuss">
  <div class="panel">
    <div class="panel-head"><span>01</span> The split</div>
    <p>What became an <code>Activity</code>, and what stayed in the body? Why does that matter on replay?</p>
  </div>
  <div class="panel">
    <div class="panel-head"><span>02</span> The key</div>
    <p>Why is the key the same on every attempt? What would <code>includeAttempt: true</code> do?</p>
  </div>
  <div class="panel">
    <div class="panel-head"><span>03</span> The trace</div>
    <p>What showed replay in the trace? Why were there two <code>DeliverResults</code> spans with the same key?</p>
  </div>
  <div class="panel">
    <div class="panel-head"><span>04</span> The eviction</div>
    <p>Why did <code>--evict</code> still lose the run? What has to change so it survives?</p>
  </div>
</div>

<p class="ex-teaser">The workflow has the right shape, and its journal still dies with the isolate. Next: put Effect Cluster under it so runs survive eviction.</p>

<!--
- 5 minutes: ask the room rather than telling, two or three answers per card
- Card 01 (The split): side effects and external reads go in `Activity.make`; orchestration stays in the body
  - `ActivatePoll`, `ClosePoll`, `SnapshotResults`, and `DeliverResults` touch SQLite or HTTP, so the engine journals their results
  - Body wires them around `DurableClock.sleep` and `Activity.retry`
  - Bare calls in the body rerun on every replay: a loose `WorkshopRoom` call, `Clock` read, or `timedPollsStarted` counter before the sleep would repeat or diverge
- Card 02 (The key): `Activity.idempotencyKey("DeliverResults")` hashes `executionId` and the step name
  - Attempt number is excluded, so attempt 1, attempt 2, and any replay after eviction send the same `Idempotency-Key`
  - `DevWebhook` spots the repeat key, skips storing again, and keeps `received = closed`
  - `includeAttempt: true` mixes the attempt number into the hash, giving each retry a new key and bringing back duplicates
- Card 03 (The trace): one trace: `PollTimer.run` at the root, `TimedPoll.execute` under it, `executionId` on every activity span
  - Run suspends after `WorkflowEngine.scheduleClock`; resumed run nests under `WorkflowEngine.deferredDone`
  - `ActivatePoll` appears again at `0 ms` with no SQL under it, read straight from the journal
  - Each `Activity.retry` attempt creates its own `DeliverResults` span (separated by `Activity.retry/DeliverResults/1` and a sleep span); both carry `idempotencyKey` because `DeliverResults` annotated its span
  - Receiver logs confirm one store and one skip
- Card 04 (The eviction): `WorkflowEngine.layerMemory` keeps the journal and clock inside the isolate
  - `--evict` drops the isolate and its in-memory journal, so nothing wakes the Poll
  - Fixing it changes only the `WorkflowEngine` layer, leaving `TimedPoll.ts` untouched
- Teaser: Lecture 5 and Exercise 4 plug Effect Cluster into that `WorkflowEngine` socket

→ Next: Lecture 5, backing this workflow with Effect Cluster.
-->
