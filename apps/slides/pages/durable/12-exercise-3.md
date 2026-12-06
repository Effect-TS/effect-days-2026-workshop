```yaml
class: hero
```

<div class="eyebrow">Block 2 · Exercise 3</div>
<h1>Make it a <span class="brand">workflow</span></h1>
<p class="welcome-sub">Rewrite the Timed Poll as an Effect Workflow</p>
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
- Timing: 20 minutes: 10 to build with your agent, 5 to compare with your neighbours, 5 to discuss as a room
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
  <div class="ex-timing">
    <div><b>10 min</b>build with your agent</div>
    <div><b>5 min</b>compare with your neighbours</div>
    <div><b>5 min</b>discuss as a room</div>
  </div>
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

→ At 10 minutes, compare with your neighbours. At 15, discuss as a room.
-->

---

```yaml
class: code
clicks: 4
```

<div class="eyebrow">Exercise 3</div>

# Discussion

<div class="ex-discuss">
  <div class="panel">
    <div class="panel-head"><span>01</span> The split</div>
    <p>What became an <code>Activity</code>, and what stayed in the body? Why does that matter on replay?</p>
    <div v-click="1" class="ex-answer">
      <div>Anything that touches SQLite or HTTP is an activity. The body only orchestrates, and bare calls in it rerun on replay.</div>
      <div class="ex-proof">4 × Activity.make · DurableClock.sleep in the body</div>
    </div>
  </div>
  <div class="panel">
    <div class="panel-head"><span>02</span> The key</div>
    <p>Why is the key the same on every attempt? What would <code>includeAttempt: true</code> do?</p>
    <div v-click="2" class="ex-answer">
      <div>It hashes <code>executionId</code> and the step name, not the attempt. <code>includeAttempt: true</code> gives each retry a new key.</div>
      <div class="ex-proof">Idempotency-Key · DevWebhook: one store, one skip</div>
    </div>
  </div>
  <div class="panel">
    <div class="panel-head"><span>03</span> The trace</div>
    <p>What showed replay in the trace? Why were there two <code>DeliverResults</code> spans with the same key?</p>
    <div v-click="3" class="ex-answer">
      <div>The resumed run replays <code>ActivatePoll</code> at 0 ms. Each retry attempt gets its own span.</div>
      <div class="ex-proof">WorkflowEngine.deferredDone · 2 × DeliverResults</div>
    </div>
  </div>
  <div class="panel">
    <div class="panel-head"><span>04</span> The eviction</div>
    <p>Why did <code>--evict</code> still lose the run? What has to change so it survives?</p>
    <div v-click="4" class="ex-answer">
      <div>The journal and clock live in the isolate. Swap the engine layer. <code>TimedPoll.ts</code> stays as it is.</div>
      <div class="ex-proof">WorkflowEngine.layerMemory · started &gt; closed + failed</div>
    </div>
  </div>
</div>

<p class="ex-teaser">The workflow has the right shape, and its journal still dies with the isolate. Next: put Effect Cluster under it so runs survive eviction.</p>

<style>
.ex-discuss {
  gap: 14px;
}
.ex-discuss .panel {
  padding: 16px 22px;
}
.ex-discuss p {
  margin-top: 6px !important;
  font-size: 18px !important;
  line-height: 1.4 !important;
}
.ex-answer {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--border-strong);
  font-size: 17px;
  line-height: 1.4;
  color: var(--fg);
}
.ex-answer code {
  white-space: nowrap;
}
.ex-proof {
  margin-top: 4px;
  font-family: "JetBrains Mono", monospace;
  font-size: 15px;
  color: var(--muted);
}
.ex-teaser {
  margin-top: 14px !important;
  font-size: 18px !important;
}
</style>

<!--
- The last 5 minutes, as a room, after 5 in small groups: ask the room rather than telling, two or three answers per card
- Card 01 (The split): side effects and external reads go in `Activity.make`; orchestration stays in the body
  - `ActivatePoll`, `ClosePoll`, `SnapshotResults`, and `DeliverResults` touch SQLite or HTTP, so the engine journals their results
  - Body wires them around `DurableClock.sleep` and `Activity.retry`
  - Bare calls in the body rerun on every replay: a loose `WorkshopRoom` call, `Clock` read, or `timedPollsStarted` counter before the sleep would repeat or diverge
- [click] Ask the room first, then reveal: SQLite or HTTP work is an activity, the body orchestrates, and four `Activity.make` calls sit around one `DurableClock.sleep`
- Card 02 (The key): `Activity.idempotencyKey("DeliverResults")` hashes `executionId` and the step name
  - Attempt number is excluded, so attempt 1, attempt 2, and any replay after eviction send the same `Idempotency-Key`
  - `DevWebhook` spots the repeat key, skips storing again, and keeps `received = closed`
  - `includeAttempt: true` mixes the attempt number into the hash, giving each retry a new key and bringing back duplicates
- [click] Ask the room first, then reveal: the key leaves out the attempt, and the receiver's one store and one skip prove it
- Card 03 (The trace): one trace: `PollTimer.run` at the root, `TimedPoll.execute` under it, `executionId` on every activity span
  - Run suspends after `WorkflowEngine.scheduleClock`; resumed run nests under `WorkflowEngine.deferredDone`
  - `ActivatePoll` appears again at `0 ms` with no SQL under it, read straight from the journal
  - Each `Activity.retry` attempt creates its own `DeliverResults` span (separated by `Activity.retry/DeliverResults/1` and a sleep span); both carry `idempotencyKey` because `DeliverResults` annotated its span
  - Receiver logs confirm one store and one skip
- [click] Ask the room first, then reveal: replay is the `0 ms` `ActivatePoll` under `WorkflowEngine.deferredDone`, and two `DeliverResults` spans means two retry attempts
- Card 04 (The eviction): `WorkflowEngine.layerMemory` keeps the journal and clock inside the isolate
  - `--evict` drops the isolate and its in-memory journal, so nothing wakes the Poll
  - Fixing it changes only the `WorkflowEngine` layer, leaving `TimedPoll.ts` untouched
- [click] Ask the room first, then reveal: `layerMemory` keeps the journal in the isolate, `started > closed + failed` shows the lost run, and the fix is a new engine layer
- Teaser: Lecture 5 and Exercise 4 plug Effect Cluster into that `WorkflowEngine` socket

→ Next: Lecture 5, backing this workflow with Effect Cluster.
-->
