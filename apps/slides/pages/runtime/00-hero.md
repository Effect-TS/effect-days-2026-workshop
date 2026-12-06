```yaml
class: hero
```

<div class="eyebrow">Block 2 · Lecture 5</div>
<h1>Wiring the <span class="brand">durable runtime</span></h1>
<p class="welcome-sub">Same workflow, new engine</p>
<div class="welcome-meta">
  <span class="tag brand">Lecture</span>
</div>

<!--
- Exercise 3 gave the Timed Poll a durable workflow shape, yet `pnpm timed-poll --new-poll --evict` still lost the run
  - `WorkflowEngine.layerMemory` kept the journal and the `TimeLimit` clock in the isolate's memory
- This lecture swaps one layer, the `WorkflowEngine`, to Effect Cluster over the Durable Object's own SQLite
  - `TimedPoll.ts` does not change at all
- Ten minutes from 16:50 to 17:00, then Exercise 4 makes `--evict` survive
  - If running long, trim in order: skip walking every span on the telemetry slide and state the counters and missing-root rule instead, fold the journal-gap slide into the swap slide's opening view, or stop the SQLite query slide after click 2 on `TimeLimit` and summarize the rest aloud

→ Start with why Exercise 3's run still died under eviction.
-->
