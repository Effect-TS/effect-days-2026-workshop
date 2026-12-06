```yaml
clicks: 3
class: code
```

<div class="eyebrow">The seams</div>

# Telemetry for the workflow

<Dur11v3AgentLoop :step="$clicks" />

<!--
- Same three-signal loop from Exercise 2: metric, trace, log
  - The workflow engine emits the activity and clock spans out of the box
  - Flag: counts (`4`), timestamps (`16:52:31`), and log wording are illustrative; `d91da054…` and `458ea40d…` are the real values for Poll 42
- [click] Metric first: both invariants hold
  - `started = closed + failed` checks that runs survived (`4 = 4 + 0`)
  - `received = closed` confirms no duplicates (`4 = 4`)
  - Remind the room: `started = closed + failed` holds under `--evict` only on a persisted engine, not on `layerMemory` in Exercise 3
- [click] Trace next: Poll 42 before and after
  - Top (Exercise 2): two `ResultsSink.deliver` calls with nothing tying them to one delivery
  - Bottom (Workflow): real span tree from `effect` 4.2.0 on `WorkflowEngine.layerMemory`, trimmed
  - One trace. `PollTimer.run` is still the root, as in Exercise 2, and `TimedPoll.execute` sits under it with `executionId` (`d91da054…`), which every activity span also carries
  - Run suspends at `WorkflowEngine.scheduleClock`; when `TimeLimit` fires, the resumed run nests under `WorkflowEngine.deferredDone`
  - Replay starts from the top: `ActivatePoll` appears again at `0 ms`, read from the journal with no SQL under it
  - Each `Activity.retry` attempt emits its own `DeliverResults` span and `ResultsSink.deliver` child, both carrying `458ea40d…`
  - Point out: the engine adds no key attribute; `idempotencyKey` appears because `DeliverResults` calls `Effect.annotateCurrentSpan`
  - Trimmed for space: replayed `scheduleClock`, `deferredResult` spans, and the retry span `Activity.retry/DeliverResults/1` plus its 1-second sleep
- [click] Logs last: stored once
  - `DevWebhook` on the Exercise 3 starter dedupes on `Idempotency-Key`, storing attempt 1 and skipping attempt 2
- Guardrails, fast tests, and telemetry made durability cheap enough to put in the prototype

→ Next: Exercise 3, rewrite the Timed Poll as a workflow.
-->
