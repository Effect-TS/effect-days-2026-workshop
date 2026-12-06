```yaml
clicks: 2
class: code
```

<div class="eyebrow">The swap</div>

# Swap the engine, not the workflow

<Rt02v3LayerStack :step="$clicks" />

<!--
- The Timed Poll is a stack of four layers, and the `WorkflowEngine` socket sits right above storage
  - `PollTimer` calls `TimedPoll`, and `TimedPoll` asks only for `WorkflowEngine` in `R`
  - Today `WorkflowEngine.layerMemory` sits at the bottom and keeps the journal and clocks in isolate memory
  - That is why Exercise 3 lost runs on `--evict`, and it is still the right engine for fast unit tests
- [click] `WorkflowEngine.layerMemory` unplugs to the right and `ClusterEngine.layer` slides in over Durable Object SQLite
  - Inside `apps/workshop/src/server/ClusterEngine.ts`, three pieces stack together: `ClusterWorkflowEngine.layer` over `SingleRunner.layer` over `SqlClient`
  - `ClusterWorkflowEngine.layer` from `effect/cluster` implements `WorkflowEngine` on `Sharding` and `MessageStorage`
  - `SingleRunner.layer` is a one-process cluster: `Sharding` with no-op runner transport, no-op runner health checks, and SQL message storage. One Durable Object is one process, so it fits without multi-node coordination
  - `SqlClient` is the `SqliteClient` that `WorkshopObject.ts` already provides over `state.raw.storage`, next to the `polls` table
  - Exact options in Exercise 4: `runnerStorage: "memory"` because one object has no shard locks to share, `shardingConfig: { entityMessagePollInterval: "1 second" }` instead of the 10-second default, and `Digest.layerWebCrypto` from `effect/crypto` to hash over-length dedup keys
  - Ends with `Layer.orDie`: `SingleRunner.layer` reads `ShardingConfig` from the environment and can fail with `ConfigError`, while `WorkshopObject`'s service build allows `never`
- [click] Checkmarks land on all three upper bars, with `0 lines changed` above the socket and the one-line diff in `WorkshopObject.ts`
  - `PollTimer.ts`, `TimedPoll.ts`, and every caller stay untouched. Once `ClusterEngine.layer` ends in `Layer.orDie`, the swap type-checks with no other edit
  - Production swap in `apps/workshop/src/server/WorkshopObject.ts`: replace `Layer.provide(WorkflowEngine.layerMemory)` with `Layer.provide(ClusterEngine.layer)`
  - Unit tests stay on `WorkflowEngine.layerMemory` on purpose. If asked why: `Sharding`'s background loops tick across every interval a 24-hour `TestClock` jump crosses, which makes `Joining`, `PresenterTokens`, and `Telemetry` tests time out, and `PollNotFound` never moves the clock. Only the restart and eviction tests plug in `ClusterEngine.layer`
  - Likely question: "What about `CloudflareWorkflowEngine` from Lecture 4?"
    - `CloudflareWorkflowEngine` in `@effect/platform-cloudflare`, marked `experimental` since 4.1.3, gives every workflow execution its own Durable Object
    - Activities would run outside `WorkshopObject` and call `WorkshopRoom` over RPC. That adds a new package and four cluster Durable Object classes, and loses the in-process restart test because it needs a `DurableObjectNamespace`
    - Right choice for a fleet of independent workflows, too much plumbing for a 20-minute exercise
    - Note if asked: `ClusterWorkflowEngine` does not run on `CloudflareCluster`, because `CloudflareCluster.layer` provides `CloudflareWorkflowEngine` with no `MessageStorage`

→ So what does this engine write to SQLite? Every step becomes a row next to your Polls.
-->
