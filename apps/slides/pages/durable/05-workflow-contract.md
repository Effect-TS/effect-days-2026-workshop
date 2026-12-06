```yaml
clicks: 4
class: code
```

<div class="eyebrow">The API</div>

# The Workflow is the contract

<Dur05v2Contracts :step="$clicks" />

<!--
- Declare a workflow the same way you declare a service
  - Left: Lecture 2's `PollTimerShape` contract, checked by the compiler
  - Right: `Workflow.make("TimedPoll", ...)` in `TimedPoll.ts`, backed by schemas the engine can store
- [click] Green links connect `input` to `payload`
  - Same two fields: `pollId` and `duration`
  - `Duration.Input` becomes `Schema.Duration` because the engine serializes the payload to storage
- [click] Blue and red links map the success and error types straight to schemas
  - `ResultsSnapshot` becomes `success`; `PollNotFound` and `ResultsDeliveryFailed` move into `Schema.Union`
  - Types are checked at compile time; schemas survive storage and replay
- [click] Amber highlights the one line with no partner in `PollTimerShape`: `idempotencyKey`
  - Maps the payload to a string, here `String(pollId)`
  - The engine hashes the workflow name and key into a deterministic `executionId` (length-prefixed as `"9:TimedPoll:42"` under the hood)
- [click] Panels lift to show how `idempotencyKey` deduplicates runs at the bottom
  - Both `TimedPoll.execute({ pollId: 42, … })` calls hash to one id; the second attaches to the existing run and awaits its result instead of starting a duplicate
  - `pollId: 43` hashes to a different id and starts a second run
- Wiring stays familiar from Lecture 2
  - `TimedPoll.toLayer(...)` registers the workflow body with the engine
  - `TimedPoll.execute(payload)` runs it and requires only `WorkflowEngine` in `R` (these schemas need no extra services)

→ You've declared the contract. How does the engine survive a restart? It writes each step down, then replays.
-->
