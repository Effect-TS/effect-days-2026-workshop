```yaml
clicks: 4
class: code
```

<div class="eyebrow">The API</div>

# The Workflow is the contract

<Dur05v2Contracts :step="$clicks" />

<!--
- Declare a workflow the same way you declare a service
  - Left: Lecture 2's `PollTimerShape` contract
  - Right: `Workflow.make("TimedPoll", ...)` with schemas and an idempotency key
- [click] `input` becomes `payload`
  - Same two fields: `pollId` and `duration`
  - `Duration.Input` becomes `Schema.Duration` because the engine serializes the payload to storage
- [click] Success and error types map straight to schemas
  - `ResultsSnapshot` becomes `success`; `PollNotFound` and `ResultsDeliveryFailed` move into `Schema.Union`
  - Types are checked at compile time; schemas survive storage and replay
- [click] One line has no partner: `idempotencyKey`
  - Maps the payload to a string, here `String(pollId)`
  - The engine hashes the workflow name and key into a deterministic `executionId`
- [click] Two calls with the same key share one run
  - Both `pollId: 42` calls hash to one id; the second attaches to the existing run and awaits its result
  - `pollId: 43` hashes to a different id and starts a second run
- Wiring stays familiar
  - `TimedPoll.toLayer(...)` supplies the body
  - `TimedPoll.execute(payload)` runs it and requires only `WorkflowEngine` in `R`

→ You've declared the contract. How does the engine survive a restart? It writes each step down, then replays.
-->
