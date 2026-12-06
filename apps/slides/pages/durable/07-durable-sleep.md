```yaml
clicks: 3
class: code
```

<div class="eyebrow">The API</div>

# A sleep that outlives the process

<Dur07aStrips :step="$clicks" />

<!--
- A durable wait stores its wake-up time outside the process instead of holding a sleeping fiber
  - Two lanes share one `0 s` to `10 s` axis, each stacking a dashed `process` strip above a solid `storage` shelf
  - Top lane is `v1`: `activate` runs, then `Effect.sleep` holds an amber hourglass fiber inside `process` while `storage` stays empty
  - Bottom lane is `workflow`: `DurableClock.sleep` writes a green `TimeLimit` token onto `storage` with a fuse to `10 s`, and `process` just awaits on a dotted line
- [click] Red `evicted` tag drops mid-wait and slices only through both `process` strips
  - Both `storage` shelves stay untouched
  - `v1` loses its amber hourglass fiber along with the isolate, and nothing in storage knows a wait was running
  - `workflow` stops its dotted await, while the `TimeLimit` token and its fuse stay on the `storage` shelf
- [click] At `10 s`, `TimeLimit` fires an amber `alarm` arrow up into `process`, a new process band runs `close`, `snapshot`, and `deliver`, and outcome pills appear: `run lost` vs `run finished`
  - The durable clock is a stored row with its wake-up timestamp. On Cloudflare, a Durable Object alarm wakes the object to read it, replacing the hand-rolled alarm from slide 3. Lecture 5 wires that up for the cluster engine
  - On wake, the engine replays `ActivatePoll` from the journal in `0 ms`, then runs `ClosePoll`, `SnapshotResults`, and `DeliverResults`. The diagram leaves off the `0 ms` replay bar to stay clean
  - Nothing wakes `v1`, so its Poll stays `active`
- [click] Bottom code bar slides in highlighting `inMemoryThreshold: 0` inside `DurableClock.sleep({ name: "TimeLimit", duration, inMemoryThreshold: 0 })`
  - Watch out for this option in Exercise 3. `DurableClock.InMemoryThreshold` defaults to `60 seconds`, and the check is `<=`, so any sleep of 60 seconds or less runs as an in-memory `DurableClock/TimeLimit` Activity with no suspend and no replay
  - Exercise 3's 10-second `pnpm timed-poll` timers and 60-second unit tests both sit at or below 60 seconds, so without `inMemoryThreshold: 0` the durable clock path never runs
  - Likely question: "Do I have to pass `inMemoryThreshold: 0` everywhere in production?" `CloudflareWorkflowEngine` provides `DurableClock.InMemoryThreshold` as `Duration.zero` automatically. `WorkflowEngine.layerMemory` and `ClusterWorkflowEngine` keep the 60-second default, so pass `inMemoryThreshold: 0` or provide `DurableClock.InMemoryThreshold` in your layer
  - Reminder for Exercise 3: `WorkflowEngine.layerMemory` still keeps the clock in isolate memory, so eviction still drops the run until Exercise 4 swaps the engine on slide 9

→ The wait outlives eviction now. What about the delivery that ran twice?
-->
