```yaml
clicks: 3
class: code
```

<div class="eyebrow">The checks</div>

# What the telemetry says now

<Rt06v3TwoIsolates :step="$clicks" />

<!--
- Start with the Exercise 2 counters before walking the trace: `started = closed + failed` and `received = closed` now both hold under `--evict`
  - Measured in the spike across six runs with four evictions: `started 6`, `closed 6`, `failed 0`, `received 6`
  - `pnpm timed-poll --new-poll --evict` prints `Poll N closed.` for the first time today. In Exercise 3 it printed `still active`
  - Caveat for Exercise 4: a resumed isolate's `closed` counter exports on a later event, so send one more request before querying Prometheus
- The waterfall shows Poll 42's real evicted trace from the spike. Blue bars are isolate 1 before eviction
  - `Workflow/TimedPoll.run` runs `ActivatePoll` and `WorkshopRoom.activatePoll`, then `WorkflowEngine.scheduleClock` writes `TimeLimit` in 40 ms total
  - Why these engine spans reach Tempo at all: Alchemy builds OTLP exporters per event, while `Sharding`'s fibers fork during object activation outside any event
  - Exercise 4's starter wraps `Layer.buildWithScope` in `Alchemy.Telemetry.provideProcessTelemetry()` in `WorkshopObject.ts` so the engine gets exporters that live as long as the instance. Without that line, only repeating `Workflow/TimedPoll.client.run` polls and the receiver's spans arrive
- [click] The hatched gap band, red `5 s` line, and `Isolate 1 evicted` callout appear
  - Nothing runs between 45 ms and 10.55 s, so the axis breaks across the quiet gap
  - Timing quirk to expect in Exercise 4: `OtlpTracer` flushes every 5 seconds by default under process telemetry, and `--evict` also fires at 5 seconds. The blue pre-eviction spans only show up if that flush beat the eviction, which happened in one of three spike runs. The green resumed spans always arrive
- [click] The green `Isolate 2` callout and spans appear on the right, under the exact same trace id
  - The alarm wakes a fresh isolate at 10.55 s: `Workflow/-/DurableClock.run` calls `WorkflowEngine.deferredDone`, then `Workflow/TimedPoll.run` resumes
  - Point at `ActivatePoll` taking `2 ms` with `replayed, no SQL`: read straight from the journal, with no `WorkshopRoom.activatePoll` child under it
  - Next come `ClosePoll`, `SnapshotResults`, and `DeliverResults` attempt 1. `ResultsSink.deliver` times out at 1002 ms while the cold `POST /api/dev/webhook` keeps running for 1502 ms
  - Then `Activity.retry/DeliverResults/1` and `DurableClock/Activity.retry/DeliverResults/1` wait 1 second, and `DeliverResults` attempt 2 succeeds in `37 ms` while `DevWebhook` deduplicates on `Idempotency-Key`
  - Both isolates land in one trace because `cluster_messages` stores `trace_id` and `span_id` on every row
  - Trimmed from the slide for space: `WorkflowEngine.deferredResult`, `DevWebhook.receive` under the first POST, and `ResultsSink.deliver` plus `DevWebhook.receive` under the second `DeliverResults`
- [click] Dashed `PollTimer.run › TimedPoll.execute` appears at the top with `?`, and red `parent missing` badges appear on both `Workflow/TimedPoll.run` rows
  - Spans export only when they end. `PollTimer.run` and `TimedPoll.execute` were still open waiting for the run when isolate 1 died, so they never exported and are always missing after an eviction
  - Tempo renders both `Workflow/TimedPoll.run` spans with a missing parent
  - Tip for Exercise 4: you cannot find an evicted run by searching Tempo for `PollTimer.run`. Query Loki for the `Webhook stored Poll N` log line, copy its `trace_id`, and run `gcx traces get -o table <TRACE_ID>`

→ Your turn. Exercise 4: back the Timed Poll workflow with Effect Cluster.
-->
