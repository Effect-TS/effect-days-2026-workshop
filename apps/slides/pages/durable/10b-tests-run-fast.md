```yaml
clicks: 2
class: code
```

<div class="eyebrow">The seams</div>

# Tests stay in-process

<Dur10v1TestRunner :step="$clicks" />

<!--
- Vitest output after wiring `PollTimer` through `TimedPoll` on `WorkflowEngine.layerMemory`
  - All six Exercise 1 tests in `test/PollTimer.test.ts` pass with the same assertions, now running the full workflow: four activities, `DurableClock.sleep`, and `Activity.retry`
  - `test/PollTimer.test.ts` shows 11 tests: the six from Exercise 1 listed by name, plus Exercise 2's five telemetry tests folded into one line
  - The filter `PollTimer.test TimedPoll.test` keeps it to these two files. Plain `PollTimer TimedPoll` also matches `test/TimedPolls.test.ts` and runs 3 files and 20 tests
  - Header badge `TestLayer + WorkflowEngine.layerMemory`: both files build their own `TestLayer` on the in-memory engine
- [click] `test/TimedPoll.test.ts` slides in with two new tests enabled by the workflow
  - `two starts for one Poll give one execution`: forks two concurrent `TimedPoll.execute` calls for the same `pollId`, checks `TimedPoll.executionId` ignores `duration`, and verifies both return the same `ResultsSnapshot` with `DeliveredResults` length `1`
  - `every delivery attempt carries the same Idempotency-Key`: runs with `RecordingResultsSink({ failFirst: 2 })` and checks `DeliveryAttempts` has 3 attempts sharing one non-empty `idempotencyKey`
- [click] Summary block fades in: `2 passed`, `13 passed`, `Duration 1.7s`
  - `TestClock.adjust` drives `DurableClock.sleep` with `inMemoryThreshold: 0` on `WorkflowEngine.layerMemory` with zero real waiting once `suspended(...)` confirms the sleep started
  - `1.7s` is the wall time vitest reports on `exercise/3-workflow-solution` (1.6 s to 1.9 s over three runs). Most of it is imports; the tests take about 0.3 s

→ Tests confirm the logic. Traces confirm what the workflow actually did at runtime.
-->
