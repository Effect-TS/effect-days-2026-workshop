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
- Three steps in order
  - Write the engine layer in `src/server/ClusterEngine.ts`
  - Plug it into the Durable Object in `WorkshopObject.ts`
  - Run `pnpm timed-poll --new-poll --evict` and check the counters and the trace
- Starter branch `exercise/4-cluster` sits on top of `exercise/3-workflow-solution`
  - Already there: the `ClusterEngine.ts` placeholder, the wake-up alarm in `WakeAlarm.ts`, telemetry exporters for the engine's fibers, and two red tests
- The goal: `pnpm timed-poll --new-poll --evict` prints `Poll N closed.` for the first time this afternoon
  - `TimedPoll.ts` doesn't change. Only the engine layer does
- Timing: 20 minutes: 10 to build with your agent, 5 to compare with your neighbours, 5 to discuss as a room
  - Steer your coding agent with `AGENTS.md`, the handout, `pnpm check`, and `pnpm test`

→ Here's where to start.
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
- Switch to `exercise/4-cluster` and start `pnpm dev` (the app plus the local Grafana stack for step 3)
  - Point agents at `docs/workshops/afternoon/exercises/4-cluster.md` and `.repos/effect/packages/effect/src/cluster/`
  - Before changing anything, two tests are red on purpose: `"a restart mid-wait finishes the run once"` and `"evicting keeps a running Timed Poll, which closes on time"`
- Step 1: replace the placeholder `layer` in `src/server/ClusterEngine.ts`
  - `ClusterWorkflowEngine.layer` on `SingleRunner.layer({ runnerStorage: "memory", shardingConfig: { entityMessagePollInterval: "1 second" } })`, with `Digest.layerWebCrypto`
  - `SingleRunner.layer` can fail with `ConfigError`, so end with `Layer.orDie`
  - Keep the other unit tests on `layerMemory`: the engine's background loops make 24-hour `TestClock` jumps time out
  - Done when `pnpm check` passes and `pnpm --filter @workshop/app test PollTimer TimedPoll` shows 21 passed
- Step 2: in `WorkshopObject.ts`, replace `Layer.provide(WorkflowEngine.layerMemory)` with `Layer.provide(ClusterEngine.layer)`
  - The `SqliteClient` it needs is already provided a few lines below, over the object's own storage
  - Done when `pnpm test` passes (287 in `@workshop/app`) and `git diff --stat` shows no change to `TimedPoll.ts`
- Step 3: under `pnpm dev`, run `pnpm timed-poll --new-poll`, then `pnpm timed-poll --new-poll --evict`
  - Both print `Poll N closed.`
  - Counters: `started = closed + failed` and `received = closed`. Make one more request first: a resumed run's counters export with a later event
  - Logs: `WorkshopObject alarm: resuming due workflows`, then one store and one skip
  - Trace: take the `trace_id` from the `Webhook stored Poll N` log line. The resumed run is there, with its root missing
- Bonus: open the object's SQLite file under `apps/workshop/.alchemy/local/` and read the run's `cluster_messages` rows
- Stuck: compare against `exercise/4-cluster-solution` after trying

→ At 10 minutes, compare with your neighbours. At 15, discuss as a room.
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
- The last 5 minutes, as a room, after 5 in small groups: ask the room rather than telling, two or three answers per card
- Card 01 (The swap): `ClusterEngine.layer` replaced `WorkflowEngine.layerMemory` in `WorkshopObject.ts`, and that's the whole change
  - `TimedPoll.execute` needs `WorkflowEngine` in `R` and nothing about storage, the seam from Lecture 2
  - `TimedPoll.ts`, `PollTimer.ts` and every caller are untouched
- [click] Ask the room first, then reveal: one layer changed, and `git diff --stat` shows 0 lines in `TimedPoll.ts`
- Card 02 (The wake-up): after `state.abort()` the `TimeLimit` row is safe, and nothing reads it
  - A Durable Object runs code only for a request or an alarm. Without the alarm, the Poll stayed active until a request happened to arrive
  - `WakeAlarm.ts` keeps one alarm on the next due message, the same pattern Effect's Cloudflare cluster runtime uses
  - Outside Cloudflare, long-lived runners poll storage for due messages, so no alarm is needed
- [click] Ask the room first, then reveal: an evicted object runs nothing until something calls it, and the alarm's log line shows the wake-up
- Card 03 (The restart test): `Layer.buildWithScope` builds the engine in its own scope over the test's SQLite
  - Closing that scope throws the engine away, as an eviction does, while the SQLite outlives it
  - The rebuilt engine reads the run from `cluster_messages` and finishes it, with one delivery
  - On `layerMemory` the journal lived in the closed scope, so `TimedPoll.poll` returns `None` and the Poll stays active
- [click] Ask the room first, then reveal: closing the scope is the eviction, and `layerMemory` loses the run with it
- Card 04 (The trace): spans export when they end, and `PollTimer.run` with `TimedPoll.execute` were still open in the evicted isolate
  - Every `cluster_messages` row stores `trace_id` and `span_id`, so the resumed run continues the original trace
  - Tempo shows the resumed `Workflow/TimedPoll.run` with a missing parent
  - The engine's spans export at all only because the starter builds its services under `Alchemy.Telemetry.provideProcessTelemetry()`
- [click] Ask the room first, then reveal: the open root is lost, and the journal's rows carry the trace id into the new isolate
- Teaser: the closing ties the afternoon's guardrails to a checklist for Monday

→ Next: closing and Q&A.
-->
