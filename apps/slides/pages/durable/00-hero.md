```yaml
class: hero
```

<div class="eyebrow">Block 2 · Lecture 4</div>
<h1>Durable <span class="brand">by default</span></h1>
<p class="welcome-sub">Work that survives restarts, retries and deploys</p>
<div class="welcome-meta">
  <span class="tag brand">Lecture</span>
</div>

<!--
- Welcome back from the break, picking up from the two Exercise 2 failures: the vanished run and the double delivery
  - Block 2 makes a prototype durable by default with `effect/workflow`, then plugs in real storage later
- Both failures share one root cause: the Timed Poll kept its progress in memory
- Goal for Lecture 4: reshape the Timed Poll into a durable workflow so restarts and retries stop breaking it

→ Start with what Exercise 2 showed.
-->
