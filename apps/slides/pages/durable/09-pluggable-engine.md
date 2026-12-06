```yaml
clicks: 2
class: code
```

<div class="eyebrow">The seams</div>

# The engine is pluggable

<Dur09v1EnginePlugboard :step="$clicks" />

<!--
- Lecture 2's plugboard with one new socket: `WorkflowEngine`
  - `TimedPoll` sits inside the app box alongside `PollTimer`, `WorkshopRoom`, and `ResultsSink`
  - `TimedPoll.execute` requires `WorkflowEngine` in `R` and knows nothing about where its journal lives
  - `PollTimer.run` keeps its signature and delegates to `TimedPoll.execute`, so callers stay unchanged
  - `WorkflowEngine.layerMemory` is plugged in on the right for Exercise 3 and tests
- [click] Point at the left plug: a persisted engine waits for Lecture 5
  - `ClusterWorkflowEngine` or `CloudflareWorkflowEngine` plugs into the same `WorkflowEngine` socket
  - Swapping it in during Exercise 4 puts the journal in storage without editing `TimedPoll.ts`
- [click] Set expectations plainly for Exercise 3
  - `layerMemory` keeps its journal inside the isolate, so `pnpm timed-poll --evict` still loses the run
  - Exercise 3 builds the durable shape; Exercise 4 swaps in storage so `--evict` survives

→ Because the engine is a layer, tests can plug in `layerMemory` and stay in-process.
-->
