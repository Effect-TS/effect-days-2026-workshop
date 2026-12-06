```yaml
clicks: 2
class: code
```

<div class="eyebrow">The seams</div>

# The engine is pluggable

<Dur09v1EnginePlugboard :step="$clicks" />

<!--
- Lecture 2's plugboard returns with one new green socket at the bottom: `WorkflowEngine`
  - Inside `The app`, `TimedPoll` sits in green next to `PollTimer`, `WorkshopRoom`, and `ResultsSink`, above Lecture 2's dimmed seams `SqlClient`, `FacilitatorIdentity`, and `WorkshopConfig`
  - `TimedPoll.execute` requires only `WorkflowEngine` in `R` and knows nothing about where its journal or clocks live
  - `PollTimer.run` keeps its exact signature. `PollTimer.make` pulls `WorkflowEngine` at layer build time and delegates `run` to `TimedPoll.execute`, so callers stay unchanged
  - On the right, `WorkflowEngine.layerMemory` is plugged in for Exercise 3 and unit tests
- [click] Dashed blue plug for `Lecture 5` slides in on the left, showing `ClusterWorkflowEngine` and `CloudflareWorkflowEngine` waiting beside the socket
  - Any persisted engine plugs into the same `WorkflowEngine` socket
  - Swapping it in during Exercise 4 edits `apps/workshop/src/server/WorkshopObject.ts` and leaves `apps/workshop/src/server/TimedPoll.ts` untouched
  - Likely question: "Which one do we use in Exercise 4?" `ClusterWorkflowEngine` on `SingleRunner`, backed by the SQLite database `WorkshopObject` already owns, so the swap stays inside one object and tests run in-process. `CloudflareWorkflowEngine` puts each execution in its own Durable Object, which fits a fleet of workflows but requires a new package and cross-object RPC
- [click] Two verdict cards appear above the plugs: `journal in storage / survives --evict` on the left, `journal in memory / --evict loses the run` in red on the right
  - Set expectations plainly for Exercise 3 right now
  - Because `WorkflowEngine.layerMemory` keeps its journal and `TimeLimit` clock in isolate memory, `pnpm timed-poll --new-poll --evict` still loses the run and leaves the Poll `active`
  - Exercise 3 builds the durable workflow shape and fixes duplicate deliveries. Exercise 4 plugs in the left side so `--evict` survives

→ Because the engine is a layer, tests can plug in `layerMemory` and stay in-process.
-->
