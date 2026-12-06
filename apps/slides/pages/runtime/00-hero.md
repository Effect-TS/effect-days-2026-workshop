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
- Exercise 3 gave the Timed Poll a durable shape
  - `pnpm timed-poll --new-poll --evict` still lost the run
- This lecture swaps one layer: the `WorkflowEngine`
  - `TimedPoll.ts` doesn't change
- Ten minutes, then Exercise 4 makes `--evict` survive

→ Start with why Exercise 3's run still died.
-->
