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
- Rewrite the Timed Poll as an `effect/workflow` Workflow on `WorkflowEngine.layerMemory`
  - `PollTimer`'s interface stays unchanged, so none of its callers change
  - Four steps in order:
    1. Implement `TimedPoll.layer` in `apps/workshop/src/server/TimedPoll.ts` with activities, a durable sleep, and an idempotency key
    2. Route `PollTimer.run` through `TimedPoll.execute` on `WorkflowEngine.layerMemory`
    3. Fill in the two `it.todo` tests in `apps/workshop/test/TimedPoll.test.ts`
    4. Run `pnpm timed-poll --new-poll` and verify replay and dedup in telemetry
- Starter branch `exercise/3-workflow` sits on top of `exercise/2-telemetry-solution`
  - Already wired for you: `TimedPoll` contract and placeholder `layer` in `TimedPoll.ts`, `ResultsSink.deliver` accepting `{ idempotencyKey }`, `DevWebhook` dedup on `Idempotency-Key`, `test/Suspended.ts`, `test/TestWebCrypto.ts`, and two `it.todo` tests in `test/TimedPoll.test.ts`
- Set expectations upfront: `pnpm timed-poll --new-poll --evict` still loses the run here
  - `WorkflowEngine.layerMemory` keeps its journal and clocks in the isolate's memory
  - Exercise 3 gets the workflow shape right; Exercise 4 swaps in Effect Cluster so runs survive eviction without touching `TimedPoll.ts`
- Timing: 20 minutes (16:30 to 16:50): 10 to build with your agent, 5 to compare with neighbours, 5 to discuss as a room
  - Steer your coding agent with `AGENTS.md`, the handout, `pnpm check`, `pnpm test`, and `gcx`
  - If running late: trim neighbour comparison to 3 minutes, and in the room discussion keep Card 03 brief so you protect Cards 01, 02, and 04

→ Put the instructions up and get the room started.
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
- Get the room started on `exercise/3-workflow`
  - Commands: `git switch exercise/3-workflow`, then `pnpm check` and `pnpm --filter @workshop/app test PollTimer TimedPoll` for the baseline (`18 passed, 2 todo` across `PollTimer.test.ts`, `TimedPoll.test.ts`, and `TimedPolls.test.ts`, with `TimedPoll.test.ts` skipped; `pnpm test` reports `284 passed, 2 todo` in `@workshop/app`), then `pnpm dev` once ready for Step 4 (app on `http://localhost:1337`, Grafana stack on `http://localhost:3000`)
  - Note on slide shorthand: file paths omit the `apps/workshop/` prefix, Step 2 omits two test files, and Step 4's eviction command needs `--new-poll` too
  - Point coding agents at `AGENTS.md`, `docs/workshops/afternoon/exercises/3-workflow.md`, and `.repos/effect/packages/effect/src/workflow/`
  - Reference solution to unblock people or compare after trying: `git diff exercise/3-workflow origin/exercise/3-workflow-solution`
- Step 1: write `TimedPoll.layer` in `apps/workshop/src/server/TimedPoll.ts`
  - Done check: `pnpm check` passes
  - Reference solution:
    - Implement `TimedPoll.layer` with `TimedPoll.toLayer(...)`
    - Wrap four `Activity.make` calls with exact names `ActivatePoll`, `ClosePoll`, `SnapshotResults` (`success: ResultsSnapshot`), and `DeliverResults`, using `PollNotFound` and `ResultsDeliveryFailed` as error schemas
    - Wrap `WorkshopRoom.activatePoll` and `WorkshopRoom.closePoll` in `Effect.asVoid(...)` so they match the default `Schema.Void`
    - Replace `Effect.sleep` with `DurableClock.sleep({ name: "TimeLimit", duration, inMemoryThreshold: 0 })`
    - Inside `DeliverResults`: call `Activity.idempotencyKey("DeliverResults")` (no `includeAttempt: true`), pass `{ idempotencyKey }` to `sink.deliver`, and annotate the span with `Effect.annotateCurrentSpan({ idempotencyKey })`
    - Retry `DeliverResults` by piping `Activity.retry({ schedule: Schedule.exponential("1 second"), times: 3 })` directly onto the bare `Activity` (if wrapped first, pass `name: "DeliverResults"`)
    - Keep all five Exercise 2 metrics: count `started` at the start of `ActivatePoll`, `closed` at the end of the body after delivery, `failed` with `Effect.tapError` on the body, per-attempt duration and `ok`/`retried` outcome inside `DeliverResults` via `Activity.CurrentAttempt` (`1` is `ok`, `> 1` is `retried`), and `failed` outcome via `Effect.tapError` after `Activity.retry`
  - Common stuck points:
    - Run never suspends or replays: missing `inMemoryThreshold: 0`. `DurableClock.InMemoryThreshold` defaults to `60 seconds`, so sleeps of 60 seconds or less (both the 10-second dev runs and the 60-second tests) run as an in-memory `DurableClock/TimeLimit` activity and `suspended(...)` hangs in tests
    - Type error on `ActivatePoll` or `ClosePoll`: both `WorkshopRoom` methods return `Poll`, not `void`. Wrap them with `Effect.asVoid`
    - `started` double-counts on replay: it was placed in the body before `DurableClock.sleep`. Move it inside `ActivatePoll`
    - `idempotencyKey` missing from trace spans: the engine adds `executionId`, not the delivery key. Call `Effect.annotateCurrentSpan({ idempotencyKey })` inside `DeliverResults`
- Step 2: route `PollTimer.run` through `TimedPoll.execute`
  - Files: `apps/workshop/src/server/PollTimer.ts`, `apps/workshop/src/server/WorkshopObject.ts`, `apps/workshop/test/PollTimer.test.ts`, and `apps/workshop/test/TestApp.ts` (the slide lists only the two server files; Step 2 updates both test files too)
  - Done check: `pnpm check` passes and `pnpm --filter @workshop/app test PollTimer` reports `11 passed`, with test logic unchanged beyond adding `yield* suspended(...)` before each test's first `TestClock.adjust` (once in `runToEnd` covers all five metric tests)
  - Reference solution:
    - Keep `PollTimerShape` and `PollTimer.run`'s signature unchanged. Take `WorkflowEngine` in `PollTimer.make`, provide it with `Effect.provideService(WorkflowEngine.WorkflowEngine, engine)`, and call `TimedPoll.execute({ pollId, duration: Duration.fromInputUnsafe(input.duration) })` inside the existing `PollTimer.run` root span
    - Merge `PollTimer.layer` and `TimedPoll.layer` over one shared `WorkflowEngine.layerMemory` in `WorkshopObject.ts`, `TestApp.ts` (inside `TimedPollsLayer(...)` so `evict` rebuilds it), and `PollTimer.test.ts` (using `Layer.provideMerge(WorkflowEngine.layerMemory)` so `suspended` can reach the engine)
  - Common stuck points:
    - `PollTimer` tests hang on `TestClock.adjust`: `TimedPoll.execute` hashes the execution id with WebCrypto on a worker thread outside `TestClock`'s control. Adjusting right after `Effect.forkChild` moves the clock before the durable sleep starts. Fix: `yield* suspended({ pollId, duration })` from `test/Suspended.ts` before the first `TestClock.adjust`
    - `WorkflowEngine` missing in `PollTimer.test.ts`: `TestLayer` used `Layer.provide` instead of `Layer.provideMerge` for `WorkflowEngine.layerMemory`
- Step 3: fill in both `it.todo` tests in `apps/workshop/test/TimedPoll.test.ts`
  - Done check: `pnpm check` passes, `pnpm test` passes with 0 todo (`286 passed` in `@workshop/app`), and `pnpm --filter @workshop/app test PollTimer TimedPoll` shows all 3 files green (`PollTimer.test.ts`, `TimedPoll.test.ts`, `TimedPolls.test.ts`) with `20 passed`
  - Reference solution:
    - Build `TestLayer` like `PollTimer.test.ts`: `TimedPoll.layer` with `Layer.provideMerge` for `WorkflowEngine.layerMemory`, `TestWebCrypto`, `RecordingResultsSink`, and `WorkshopRoomLayer`, over in-memory SQLite and fixed `WorkshopConfig`
    - `"two starts for one Poll give one execution"`: check `TimedPoll.executionId` ignores duration, fork two concurrent `TimedPoll.execute` calls for the same `pollId`, wait with `suspended`, adjust `TestClock`, join both fibers, and assert equal `ResultsSnapshot` and `DeliveredResults` length `1`
    - `"every delivery attempt carries the same Idempotency-Key"`: pass `{ failFirst: 2 }` to `RecordingResultsSink`, wait with `suspended`, advance `TestClock` past duration and retry backoff, read `DeliveryAttempts` with `Ref.get`, and assert 3 attempts all sharing one non-empty `idempotencyKey`
  - Common stuck point: Test 2 hangs on retry backoff if `TestWebCrypto` is left out of `TestLayer`. Real WebCrypto inside `DeliverResults` lets retry sleeps start behind the moved `TestClock`
- Step 4: verify in telemetry under `pnpm dev`
  - Run `pnpm timed-poll --new-poll` a few times, then `pnpm timed-poll --new-poll --evict` once. Flag the slide's shorthand (`pnpm timed-poll --new-poll, then --evict`): do not run bare `pnpm timed-poll --evict`, or it reuses the first Poll and evicts nothing
  - Done check:
    - Prometheus (`gcx metrics query`): `workshop_webhook_received_total` equals `workshop_timed_polls_closed_total` (difference `0`)
    - Tempo (`gcx traces query` for `TimedPoll.execute`, then `gcx traces get -o table <TRACE_ID>` or `http://localhost:3000/explore`): `PollTimer.run` at root, `TimedPoll.execute` under it with `executionId`, `ActivatePoll`, `WorkflowEngine.scheduleClock` (`TimeLimit`), then `WorkflowEngine.deferredDone` with `0 ms` replayed `ActivatePoll`, `ClosePoll`, `SnapshotResults`, and two sibling `DeliverResults` spans with the same `idempotencyKey`
    - Loki (`gcx logs query` by `trace_id`): one `Webhook stored Poll N` line and one `Webhook skipped Poll N: Idempotency-Key <key> already stored` line
    - After `--evict`: Poll stays active and `started > closed + failed` (expected on `layerMemory`)
  - Common stuck points:
    - Second `pnpm timed-poll` run adds no new activities, delivery, or counter increment: missing `--new-poll`. Without it, the script reuses the first Poll, so `TimedPoll.execute` attaches to the finished run and returns at once while the CLI still waits 15 seconds and prints `Poll N closed.`
    - `gcx` cannot find the local stack: run `gcx` from the repo root so it reads `.gcx.yaml` (`lgtm-local`), and wait for `pnpm timed-poll --new-poll` to finish so spans flush
- Bonus and pacing
  - Bonus (no code): use the trace to explain why `pnpm timed-poll --new-poll --evict` still drops the run and which layer changes next
  - Call time at 10 minutes for neighbour comparison and at 15 minutes for room discussion
  - If the room runs late: cut Step 4 to one `pnpm timed-poll --new-poll` run and one `pnpm timed-poll --new-poll --evict` run, or move into discussion after Step 3

→ At 10 minutes, compare with your neighbours. At 15, pull the room together for discussion.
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
- Run the last 5 minutes as a room: ask before each click and take one or two answers per card
  - If running short on time: keep Card 03 to 30 seconds and protect Cards 01 and 04 (Card 04 sets up Lecture 5)
- Card 01 (The split): ask what became an `Activity`, what stayed in the body, and why replay cares
  - Steer toward: anything touching SQLite or HTTP (`ActivatePoll`, `ClosePoll`, `SnapshotResults`, `DeliverResults`) goes in `Activity.make` so the engine journals its result. The body only wires them around `DurableClock.sleep` and `Activity.retry`
  - Why it matters on replay: bare effects in the body rerun on every replay. A loose `WorkshopRoom` call, `Clock` read, or `timedPollsStarted` counter before the sleep would repeat or diverge
  - Likely question: "What if a crash happens halfway through an activity?" Only finished activities are journaled, so replay reruns an unfinished activity. That is why `WorkshopRoom.closePoll` is a no-op on an already-closed Poll
- [click] Reveals Card 01's answer (`4 × Activity.make · DurableClock.sleep in the body`): confirm the rule, side effects in activities, orchestration in the body
- Card 02 (The key): ask why the key stays the same across retries and what `includeAttempt: true` would do
  - Steer toward: `Activity.idempotencyKey("DeliverResults")` hashes `${executionId}-DeliverResults` (for Poll 42, execution id `d91da05408bc5bdf0316d36077ae4f67` produces `458ea40da8a3e3d8e62280192bedfc3a`). Attempt number is left out, so attempt 1, attempt 2, and any replay send the same `Idempotency-Key`
  - With `includeAttempt: true`, the hash includes `CurrentAttempt` (`${executionId}-${attempt}-${name}`), giving each retry a fresh key and bringing back duplicates
  - Likely question: "Does this give us exactly-once on Slack or Discord?" No. Dedup requires both sides: a stable key on the sender and dedup on the receiver. Receivers without dedup stay at-least-once
- [click] Reveals Card 02's answer (`Idempotency-Key · DevWebhook: one store, one skip`): point out that `DevWebhook` storing once and skipping the retry is what brought `received = closed`
- Card 03 (The trace): ask what proved replay in the trace and why two `DeliverResults` spans shared one key
  - Steer toward: one trace rooted at `PollTimer.run` with `TimedPoll.execute` under it. After `WorkflowEngine.scheduleClock`, the resumed run nests under `WorkflowEngine.deferredDone`, where `ActivatePoll` appears again at `0 ms` with no SQL under it, read straight from the journal
  - Each `Activity.retry` attempt creates its own `DeliverResults` span (separated by `Activity.retry/DeliverResults/1` and its sleep span). Both carry `idempotencyKey` because `DeliverResults` annotated its span, and the receiver logs confirm one store and one skip
- [click] Reveals Card 03's answer (`WorkflowEngine.deferredDone · 2 × DeliverResults`): summarize both visual proofs, `0 ms` replayed `ActivatePoll` and two retry spans with the same key
- Card 04 (The eviction): ask why `pnpm timed-poll --new-poll --evict` still lost the run and what has to change
  - Steer toward: `WorkflowEngine.layerMemory` stores the journal and scheduled clock inside the isolate's memory, so eviction wipes both and nothing wakes the Poll (`started > closed + failed`)
  - To survive eviction, swap only the `WorkflowEngine` layer. `TimedPoll.ts` does not change
- [click] Reveals Card 04's answer (`WorkflowEngine.layerMemory · started > closed + failed`): point to the teaser line at the bottom
- Bridge to Lecture 5: the workflow has the right shape, and its journal still dies with the isolate. Next, we plug Effect Cluster into that `WorkflowEngine` socket

→ Next: Lecture 5, wiring the durable runtime with Effect Cluster.
-->
