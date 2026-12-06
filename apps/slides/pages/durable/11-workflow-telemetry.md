```yaml
clicks: 3
class: code
```

<div class="eyebrow">The seams</div>

# Telemetry for the workflow

<Dur11v3AgentLoop :step="$clicks" />

<!--
- Same three-signal loop from Exercise 2 verifies the workflow: metric, trace, log
  - `effect/workflow` emits spans for execution, activities, and durable clocks out of the box, flowing into Block 1's local Grafana stack
  - Flag if asked: the count `4`, timestamps `16:52:31` and `16:52:33`, vote tally `Tabs: 12, Spaces: 5`, and shortened log lines are illustrative; `d91da054…` and `458ea40d…` are the real SHA-256 values for Poll 42
- [click] Camera dollies onto the `metric` plane, ringing both green check cards above the step chart
  - `started 4 = closed 4 + failed 0` confirms runs finished, and `received 4 = closed 4` confirms no duplicate webhooks, with the purple `received` line sitting right on top of `closed` and `no gap`
  - Remind the room: in Exercise 3 on `WorkflowEngine.layerMemory`, `received = closed` holds right away, while `started = closed + failed` still breaks after `pnpm timed-poll --new-poll --evict` until Exercise 4 swaps in a persisted engine
- [click] Camera dollies onto the `trace` plane, stacking Exercise 2's waterfall above the Workflow waterfall for Poll 42
  - Top waterfall is Exercise 2: `Effect.sleep` leaves a blank gap with `no span`, and the two `ResultsSink.deliver` calls have nothing linking them to one delivery
  - Bottom waterfall is the real span tree from `effect` 4.2.0 on `WorkflowEngine.layerMemory`, trimmed for space
  - Everything stays in one trace: `PollTimer.run` stays at the root with `workshop.poll.id`, and `TimedPoll.execute` sits under it with `executionId` `d91da054…`, which the engine also puts on every Activity and clock span
  - Run 1 runs `ActivatePoll`, writes `TimeLimit` in `WorkflowEngine.scheduleClock`, and suspends
  - When `TimeLimit` fires, the resumed run nests under `WorkflowEngine.deferredDone` and replays from the top: `ActivatePoll` appears again tagged `replayed · 0 ms`, read from the journal with no SQL under it
  - `ClosePoll` and `SnapshotResults` run once each, then `Activity.retry` gives each delivery attempt its own `DeliverResults` span and `ResultsSink.deliver` child: red `timeout 1 s` first, pink `retry` second, both tagged `key 458ea40d…`
  - Call out for Exercise 3: the engine adds `executionId`, not `idempotencyKey`. The key shows up on both `DeliverResults` spans because `DeliverResults` calls `Effect.annotateCurrentSpan({ idempotencyKey })`
  - Trimmed for space: `WorkflowEngine.deferredResult` spans, a replayed `WorkflowEngine.scheduleClock`, and `Activity.retry/DeliverResults/1` plus its 1-second backoff sleep between the two `DeliverResults` spans
- [click] Camera dollies onto the `log` plane for `POST /api/dev/webhook`, ringing the stored line and dimming the skipped retry above `stored once`
  - Attempt 1 stores Poll 42 under `key=458ea40d…`; attempt 2 arrives two seconds later with the same key and `DevWebhook` skips storing and counting it
  - Note on real log text: `apps/workshop/src/server/DevWebhook.ts` logs `Webhook stored Poll N "<question>": ... (total T)` and `Webhook skipped Poll N: Idempotency-Key <key> already stored`, and puts `idempotencyKey` on the `DevWebhook.receive` span
- Block 1's guardrails, sub-second tests, and local telemetry are what made durability cheap enough to build into the prototype

→ Next: Exercise 3, rewrite the Timed Poll as a workflow.
-->
