```yaml
clicks: 4
class: code
```

<div class="eyebrow">Metrics</div>

# What a trace can't show you

<GhostRunWaterfall :step="$clicks" />

<!--
- Same Timed Poll waterfall, but the Durable Object vanishes mid-sleep
  - Worker's POST made its RPC call to WorkshopObject
  - In the DO, PollTimer.run started, activatePoll ended in 16 ms, and the timer is sleeping for 60 seconds
  - closePoll, getResults and deliver haven't happened yet (dim)
- [click] The Durable Object is evicted while PollTimer.run is still open
  - Happens on a deploy, a crash, or in the exercise via state.abort() behind a dev-only route
- [click] Nothing from the Durable Object reaches the backend (two reasons)
  - Reason 1: spans queue for export only when they end, so PollTimer.run is never sent
  - Effect's OtlpTracer hands spans to the exporter in end(), and the export interval only batches ended spans
  - Reason 2: Alchemy builds exporters per event and flushes when the event's scope closes; state.waitUntil held the starting call's scope open, so eviction prevents the flush
  - Every DO span and log for the run vanishes, including activatePoll even though it ended long before eviction (measured under pnpm dev with state.abort())
- [click] The Worker's POST span still reaches the backend
  - The Worker's request is its own event with its own exporters, and it finished normally
  - Backend shows the request with only its auth span under it, nothing from the DO, identical to a call still running
  - Measured under pnpm dev: a normal start also shows TimedPolls.start from the DO; an evicted one doesn't
  - Nothing in the trace marks the run as dead; you'd already have to know to go looking for it
- [click] Two counters underneath give a positive signal
  - From the metrics backend, not the trace backend: workshop.timed_polls.started increments before the sleep; workshop.timed_polls.closed increments when the run closes the poll
  - Room-wide totals: 12 started, 11 closed; healthy lines move together except for active sleeps, while sparklines here show closed flattening as started climbs
  - With no timer waiting, 12 vs 11 proves a run disappeared, so you go find its trace (in the spike, aborted runs showed 6 started vs 2 finished)
  - Caveat: counters survive in dev because Worker and DO share one isolate and metrics registry; deployed, they're separate isolates, so an unflushed started increment dies with the DO
- If someone asks: some tools do show in-progress spans
  - Pydantic Logfire sends a placeholder "pending span" on start, but that's not part of OTLP and not what this stack does

→ So which instruments do we have for questions like this?
-->
