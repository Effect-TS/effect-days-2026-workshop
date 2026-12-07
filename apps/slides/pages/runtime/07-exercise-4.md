```yaml
class: hero
```

<div class="eyebrow">Block 2 · Exercise 4</div>
<h1>Make it <span class="brand">survive</span></h1>
<p class="welcome-sub">Back the Workflow with Effect Cluster</p>
<div class="welcome-meta">
  <span class="tag brand">Exercise</span>
</div>

<!--
- Kick off Exercise 4: back the Timed Poll workflow with Effect Cluster so runs survive eviction
  - Slot is 20 minutes (17:00 to 17:20): 10 min build with your agent, 5 min compare with neighbours, 5 min room discussion
  - If the room is running late, cut neighbour comparison to 2 minutes so you still reach the 17:20 closing
- Three steps in order
  - Step 1: implement `ClusterEngine.layer` in `apps/workshop/src/server/ClusterEngine.ts`
  - Step 2: swap it into `apps/workshop/src/server/WorkshopObject.ts`
  - Step 3: run `pnpm timed-poll --new-poll --evict` and verify counters, logs, and the trace
- Starter branch `exercise/4-cluster` sits on top of `exercise/3-workflow-solution`
  - Already wired: the `ClusterEngine.ts` placeholder, `WakeAlarm.ts`, `Alchemy.Telemetry.provideProcessTelemetry()` in `WorkshopObject.ts`, and two red tests that prove the gap
- The goal: `pnpm timed-poll --new-poll --evict` prints `Poll N closed.` for the first time today
  - `TimedPoll.ts` does not change at all. Only the engine layer swaps
- Steer your coding agent with `AGENTS.md`, the handout, `pnpm check`, `pnpm test`, and `gcx`

→ Here are the exact steps and commands to start.
-->

---

```yaml
class: code
```

<div class="eyebrow">Exercise 4</div>

# Instructions

<div class="ex-start">
<ol class="ex-steps">
  <li>
    <b>Write the engine layer</b>
    <span class="mono">src/server/ClusterEngine.ts</span>
  </li>
  <li>
    <b>Plug it into the Durable Object</b>
    <span class="mono">src/server/WorkshopObject.ts</span>
  </li>
  <li>
    <b>Evict a run and watch it finish</b>
    <span class="mono">pnpm timed-poll --new-poll --evict</span>
  </li>
</ol>
<div class="ex-term">

```bash
git switch exercise/4-cluster
pnpm dev
```

<div class="ex-given">
  <p>Everything else is in the handout:</p>
  <ul>
    <li><code>docs/workshops/afternoon/exercises/4-cluster.md</code></li>
    <li>What's already there, the names, and what "done" means</li>
    <li>The <code>gcx</code> queries for the counters and the trace</li>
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
- Start the room on `exercise/4-cluster` and check the two intentional failures first
  - Commands: `git switch exercise/4-cluster`, `pnpm check`, `pnpm --filter @workshop/app test PollTimer TimedPoll`, then `pnpm dev` for Step 3
  - The slide shortens file paths to `src/server/...` instead of `apps/workshop/src/server/...`, and shows `pnpm dev` right below `git switch` even though `pnpm dev` is only needed for Step 3
  - Before any edits: `pnpm check` passes, and the test filter shows 19 passed, 2 failed. `"a restart mid-wait finishes the run once"` in `TimedPoll.test.ts` fails with `TimedPoll <id> never completed`, and `"evicting keeps a running Timed Poll, which closes on time"` in `TimedPolls.test.ts` fails with `expected 'active' to equal 'closed'`
  - Point agents at `docs/workshops/afternoon/exercises/4-cluster.md` and `.repos/effect/packages/effect/src/cluster/`
- Step 1: implement `layer` in `apps/workshop/src/server/ClusterEngine.ts`
  - Reference solution: `ClusterWorkflowEngine.layer` provided with `SingleRunner.layer({ runnerStorage: "memory", shardingConfig: { entityMessagePollInterval: "1 second" } })`, both from `effect/cluster`, and `Digest.layerWebCrypto` from `effect/crypto`, ending with `Layer.orDie`
  - Why each piece: `runnerStorage: "memory"` fits a single Durable Object with no shared shard locks while messages and replies stay in SQLite; `"1 second"` poll interval keeps a 10 s run inside `pnpm timed-poll`'s 5 s slack (default is 10 s); `Digest.layerWebCrypto` hashes over-length dedup keys; `Layer.orDie` clears `ConfigError` from `SingleRunner.layer` so the type stays `Layer.Layer<WorkflowEngine, never, SqlClient>`
  - Check on screen for done: `pnpm check` passes and `pnpm --filter @workshop/app test PollTimer TimedPoll` shows 3 files green, 21 passed
- Step 2: wire the layer in `apps/workshop/src/server/WorkshopObject.ts`
  - Reference solution: replace `Layer.provide(WorkflowEngine.layerMemory)` with `Layer.provide(ClusterEngine.layer)` and update the comment above it. It gets `SqlClient` from the layer already provided a few lines below over `state.raw.storage`
  - Check on screen for done: `pnpm check` and `pnpm test` pass (287 passed in `@workshop/app`), and `git diff --stat` shows no change to `TimedPoll.ts`
- Step 3: verify survival under `pnpm dev`
  - Commands in a second terminal: `pnpm timed-poll --new-poll`, then `pnpm timed-poll --new-poll --evict`
  - Check on screen for done: both print `Poll N closed.`
  - Metrics check: send one more request first (a resumed run's counters export on a later event), then run the two `gcx metrics query` commands from the handout and confirm `started = closed + failed` and `received = closed`
  - Logs check: `gcx logs query --since 30m -o table '{service_name="workshop"} |~ "alarm|Webhook"'` shows `WorkshopObject alarm: resuming due workflows`, then one `Webhook stored Poll N` and one `Webhook skipped Poll N`
  - Trace check: a normal run still shows the full workflow tree under `PollTimer.run`. For the evicted run, copy `trace_id` from `Webhook stored Poll N` and run `gcx traces get -o table <TRACE_ID>`. Expect a missing root, `Workflow/-/DurableClock.run`, and the resumed `Workflow/TimedPoll.run` with replayed `ActivatePoll`, `ClosePoll`, `SnapshotResults`, and `DeliverResults`
- Common ways people get stuck while you walk the room
  - Type error on `ConfigError`: missing `Layer.orDie` at the end of `ClusterEngine.layer`
  - Type error on missing `Digest`: provide `Digest.layerWebCrypto` from `effect/crypto`
  - `--evict` prints `still active` or finishes late: either `entityMessagePollInterval` stayed at the 10 s default instead of `"1 second"`, or someone missed Step 2 and left `WorkflowEngine.layerMemory` in `WorkshopObject.ts` while Step 1's tests pass against `ClusterEngine.layer` directly
  - Other unit tests time out or hang: do not change `TestApp`'s default from `WorkflowEngine.layerMemory`. `Sharding` loops tick across 24-hour `TestClock` jumps (`Joining`, `PresenterTokens`, `Telemetry`) and `PollNotFound` never advances the clock
  - Counters look mismatched right after `--evict`: send one more request to flush the resumed isolate's counters, and check equality rather than raw totals (the 30-minute window includes earlier exercises)
  - Can't find the evicted trace by `PollTimer.run`: the root span died with the isolate. Start from the `Webhook stored` log line to get `trace_id`. Pre-eviction spans may or may not appear because export flushes every 5 s and `--evict` fires at 5 s
- Bonus for fast finishers (reference agent run took ~3.5 min)
  - Inspect `cluster_messages` in the SQLite file under `apps/workshop/.alchemy/local/` (`WorkshopObject` folder) to see which row woke the alarm: the `Workflow/-/DurableClock` `run` row for `TimeLimit` with its `deliver_at` timestamp
  - Read `WakeAlarm.ts` and explain why `armBy` only moves the alarm earlier instead of calling plain `setAlarm`: one Durable Object shares one alarm across overlapping polls, so a plain `setAlarm` from a later, longer poll would overwrite an earlier poll's wake-up; `armBy` checks `current === null || current > at`
- If someone is stuck after trying: `git diff exercise/4-cluster origin/exercise/4-cluster-solution`
- Timing: at 10 minutes call time for 5 minutes of neighbour comparison; at 15 minutes bring the room back for discussion. If running late, trim neighbour comparison to 2 minutes

→ At 15 minutes, bring the room together for the four discussion questions.
-->

---

```yaml
class: code
clicks: 4
```

<div class="eyebrow">Exercise 4</div>

# Discussion

<div class="ex-discuss">
  <div class="panel">
    <div class="panel-head"><span>01</span> The swap</div>
    <p>What changed, and what didn't? Why does <code>TimedPoll.ts</code> not need to know the engine changed?</p>
    <div v-click="1" class="ex-answer">
      <div>One layer changed. The workflow only asks for a <code>WorkflowEngine</code>, so it can't tell which one it got.</div>
      <div class="ex-proof">git diff --stat · TimedPoll.ts 0 lines</div>
    </div>
  </div>
  <div class="panel">
    <div class="panel-head"><span>02</span> The wake-up</div>
    <p>The journal was in SQLite. Why did the run still need an alarm to finish after an eviction?</p>
    <div v-click="2" class="ex-answer">
      <div>An evicted object runs nothing until a request or an alarm arrives. The alarm wakes it to read the due row.</div>
      <div class="ex-proof">WakeAlarm.ts · onAlarm</div>
    </div>
  </div>
  <div class="panel">
    <div class="panel-head"><span>03</span> The restart test</div>
    <p>What does closing the engine's scope stand for? Why does the same test fail on <code>layerMemory</code>?</p>
    <div v-click="3" class="ex-answer">
      <div>The eviction: the engine goes, SQLite stays. On <code>layerMemory</code> the journal goes with the scope.</div>
      <div class="ex-proof">TimedPoll.poll → None on layerMemory</div>
    </div>
  </div>
  <div class="panel">
    <div class="panel-head"><span>04</span> The trace</div>
    <p>Why is the evicted run's root span missing, and why do the resumed spans still land in the same trace?</p>
    <div v-click="4" class="ex-answer">
      <div>The root was still open when the isolate died. The journal's rows carry the trace id across.</div>
      <div class="ex-proof">parent missing · cluster_messages.trace_id</div>
    </div>
  </div>
</div>

<p class="ex-teaser">The Timed Poll survives eviction now, and the workflow didn't change. Next: what to take home on Monday.</p>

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
- Run the last 5 minutes as a room discussion: ask for two or three answers per card before clicking to reveal
  - If running late, take one answer per card, or discuss Cards 01 and 02 and summarize Cards 03 and 04 aloud so you reach the closing by 17:20
- Card 01 (The swap): ask what changed, what stayed untouched, and why `TimedPoll.ts` didn't care
  - Steer toward: `TimedPoll.execute` and `TimedPoll.layer` only require `WorkflowEngine` in `R` and know nothing about storage, the seam from "Design the seams". `TimedPoll.ts`, `PollTimer.ts`, and every caller stayed untouched
- [click] Reveals Card 01 answer ("One layer changed...") and proof (`git diff --stat · TimedPoll.ts 0 lines`)
  - Reinforce: replacing `WorkflowEngine.layerMemory` with `ClusterEngine.layer` in `WorkshopObject.ts` was the entire production swap
- Card 02 (The wake-up): ask why a persisted journal in SQLite still needed an alarm after eviction
  - Steer toward: after `state.abort()`, the `TimeLimit` row is safe on disk, but an evicted Durable Object runs nothing until a request or an alarm arrives
  - Detail if asked: `WakeAlarm.ts` mirrors `CloudflareCluster` by keeping one alarm on the next due row, moving it only earlier when a new poll starts, and re-arming or deleting after `onAlarm`. Outside Cloudflare, long-lived runners poll storage directly every `entityMessagePollInterval`, so no alarm is needed
- [click] Reveals Card 02 answer ("An evicted object runs nothing...") and proof (`WakeAlarm.ts · onAlarm`)
  - Reinforce: the `WorkshopObject alarm: resuming due workflows` log line is the proof that the alarm woke the object
- Card 03 (The restart test): ask what closing the engine's scope represents and why `layerMemory` fails the same test
  - Steer toward: `Layer.buildWithScope` puts the engine in its own scope over the test's SQLite. Closing that scope mimics eviction because the engine disappears while SQLite stays. Rebuilding on the same SQLite reads `cluster_messages` and finishes with one delivery
  - On `layerMemory`, the journal lived inside the closed scope, so `TimedPoll.poll` returns `None` and the Poll stays `active`
- [click] Reveals Card 03 answer ("The eviction: the engine goes, SQLite stays...") and proof (`TimedPoll.poll → None on layerMemory`)
  - Reinforce: we tested durability across restarts in-process in milliseconds, without deploying or spinning up containers
- Card 04 (The trace): ask why the evicted run's root span is missing and how the resumed spans still join the same trace
  - Steer toward: spans export when they end. `PollTimer.run` and `TimedPoll.execute` were still open when the isolate died, so they never exported. Every `cluster_messages` row stores `trace_id` and `span_id`, so the resumed `Workflow/TimedPoll.run` attaches to the original trace with a missing parent
  - Detail if asked: the engine's spans reach Tempo at all because the starter wraps the instance build in `Alchemy.Telemetry.provideProcessTelemetry()`
- [click] Reveals Card 04 answer ("The root was still open when the isolate died...") and proof (`parent missing · cluster_messages.trace_id`)
  - Reinforce: that is why Step 3 starts from `Webhook stored Poll N` in the logs to grab `trace_id`
- Close with the teaser at the bottom: the Timed Poll survives eviction and the workflow never changed

→ Next: wrap up with what to take home on Monday, then Q&A.
-->
