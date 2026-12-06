```yaml
clicks: 3
class: code
```

<div class="eyebrow">The checks</div>

# What the telemetry says now

<Rt06v3TwoIsolates :step="$clicks" />

<!--
- First, the counters: `started = closed + failed` now holds under `--evict`
  - Spike, six runs, four evicted: `started 6`, `closed 6`, `failed 0`, `received 6`
  - `pnpm timed-poll --new-poll --evict` prints `Poll N closed.` In Exercise 3 it printed `still active`
  - A resumed run's `closed` is exported with a later event, so query after one more request
- This is the evicted run's trace, Poll 42, from the spike. Blue is the first isolate
  - `Workflow/TimedPoll.run` starts, `ActivatePoll` runs, `WorkflowEngine.scheduleClock` stores the clock
  - The engine's spans export at all only because the starter wraps the instance build in `Alchemy.Telemetry.provideProcessTelemetry()`. Without it, none of them reach the backend
- [click] The isolate is evicted at 5 seconds
  - Nothing runs for the next five and a half seconds. The axis breaks across that gap
  - These blue spans arrive only if the 5-second periodic export ran before the eviction. One of three spike runs had them
- [click] The alarm wakes a new isolate, in green
  - `DurableClock.run` and `deferredDone`, then the workflow runs again
  - `ActivatePoll` takes 2 ms: replayed from the journal, no SQL under it
  - `ClosePoll`, `SnapshotResults`, `DeliverResults` with a 1.5 s webhook, the retry and its durable clock, the second `DeliverResults`
  - Same trace id as before the eviction: the journal's message rows store `trace_id` and `span_id`
  - Trimmed for space: `WorkflowEngine.deferredResult`, `DevWebhook.receive` under the POST, and the spans under the second `DeliverResults`
- [click] What's missing is the root: `PollTimer.run` and `TimedPoll.execute`
  - Still open when the isolate died, so never exported. That is always lost
  - Tempo shows both `Workflow/TimedPoll.run` spans with a missing parent
  - Find the trace from the `trace_id` on the run's `Webhook stored Poll N` log line

→ Exercise 4: back the Workflow with Effect Cluster
-->
