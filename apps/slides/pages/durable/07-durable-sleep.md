```yaml
clicks: 3
class: code
```

<div class="eyebrow">The API</div>

# A sleep that outlives the process

<Dur07aStrips :step="$clicks" />

<!--
- A durable wait stores its wake-up time outside the process
  - Top: v1 holds `Effect.sleep` as a fiber inside the Durable Object isolate; storage has nothing
  - Bottom: `DurableClock.sleep` writes a `TimeLimit` clock to storage while the process awaits it
- [click] Eviction slices both process strips at the same moment
  - Storage stays intact in both lanes
  - v1 loses its sleeping fiber; the workflow keeps its `TimeLimit` clock on the storage shelf
- [click] At 10 seconds the `TimeLimit` clock fires
  - The clock is a stored row with its wake-up time. On Cloudflare, a Durable Object alarm is what wakes the object to read it (Lecture 5 wires that up)
  - The alarm boots a new isolate; the engine replays `ActivatePoll` from the journal, then runs `close`, `snapshot`, and `deliver`
  - Nothing wakes v1: run lost
- [click] Watch out for the option you have to set: `inMemoryThreshold: 0`
  - `DurableClock.InMemoryThreshold` defaults to 60 seconds; sleeps at or below it run as an in-memory Activity with no suspend or replay
  - Exercise 3 uses 10-second timers, so without `inMemoryThreshold: 0` the durable clock path never runs
  - Persisted engines like `CloudflareWorkflowEngine` set `InMemoryThreshold` to `Duration.zero` for you
  - Exercise 3 still runs on `layerMemory` (so the clock lives in memory there); slide 9 explains the engine swap

→ The wait outlives eviction now. What about the delivery that ran twice?
-->
