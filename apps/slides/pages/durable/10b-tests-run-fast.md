```yaml
clicks: 2
class: code
```

<div class="eyebrow">The seams</div>

# Tests stay in-process

<Dur10v1TestRunner :step="$clicks" />

<!--
- The test run after wiring `PollTimer` through `TimedPoll` on `WorkflowEngine.layerMemory`
  - All six Exercise 1 tests run the full workflow: activities, durable clock, and delivery
  - Exercise 2's five telemetry tests still run too (omitted here for space)
- [click] Two new tests in `test/TimedPoll.test.ts` enabled by the workflow
  - Two starts for one Poll attach to one execution via `idempotencyKey`
  - Every delivery attempt carries the same `Idempotency-Key`, verified through `RecordingResultsSink`
- [click] Eight tests pass in under a second with no real waiting
  - `TestClock.adjust` drives `DurableClock.sleep` with `inMemoryThreshold: 0` on `layerMemory` once the forked workflow reaches the sleep
  - Flag: `~0.6s` on screen is illustrative, not a measured Exercise 3 run

→ Tests confirm the logic. Traces confirm what the workflow actually did at runtime.
-->
