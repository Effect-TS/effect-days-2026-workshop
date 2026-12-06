```yaml
clicks: 2
class: code
```

<div class="eyebrow">The swap</div>

# Swap the engine, not the workflow

<Rt02v3LayerStack :step="$clicks" />

<!--
- The Timed Poll is a stack of layers
  - `PollTimer` on `TimedPoll`, `TimedPoll` on the `WorkflowEngine` socket, the engine on storage
  - Today the bottom bar is `WorkflowEngine.layerMemory`: journal and clocks live in the isolate
  - That's why `--evict` lost the run in Exercise 3
- [click] Swap the bottom bar, nothing else
  - `ClusterEngine.layer` is `ClusterWorkflowEngine.layer` on `SingleRunner.layer`, over a `SqlClient`
  - The `SqlClient` is the one `WorkshopObject` already provides over `state.raw.storage`, next to the `polls` table
  - `SingleRunner` is a one-process cluster: `Sharding` with no-op runner transport and SQL message storage. One Durable Object is one process, so that's the right size
  - It ends in `Layer.orDie`: `SingleRunner.layer` reads `ShardingConfig` and can fail with `ConfigError`, and the object's build allows no errors
- [click] The bars above didn't move
  - `TimedPoll.ts`, `PollTimer.ts` and every caller stay as they are. In the spike the swap type-checked with no other change
  - The only edit is one line in `WorkshopObject.ts`: `Layer.provide(WorkflowEngine.layerMemory)` becomes `Layer.provide(ClusterEngine.layer)`
  - Unit tests stay on `layerMemory`
  - If asked about `CloudflareWorkflowEngine` from Lecture 4: it gives every execution its own Durable Object. Activities would run outside `WorkshopObject` and reach `WorkshopRoom` over RPC, with a new package and four new Durable Object classes. Good for a fleet of workflows, too big for 20 minutes

→ So where does the journal go? The journal is rows next to your Polls.
-->
