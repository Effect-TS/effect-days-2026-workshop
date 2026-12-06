```yaml
clicks: 4
class: code
```

<div class="eyebrow">Metrics</div>

# What a trace can't show you

<GhostRunWaterfall :step="$clicks" />

<!--
- Same Timed Poll waterfall for `poll 7`, split into `Worker` and `Durable Object` rows while the timer sleeps.
  - Worker's lilac bar `POST /api/facilitator/polls/:pollId/timer` made its RPC call to `WorkshopObject` and returned right away.
  - In the Durable Object, `PollTimer.run` is still open across the `Effect.sleep 60 s` band, `WorkshopRoom.activatePoll` already finished near 0 s, and `closePoll`, `getResults`, and `ResultsSink.deliver` stay dim because they have not run yet.
- [click] A red vertical line flashes mid-sleep with `Durable Object evicted`.
  - Happens on a deploy, a crash, or in Exercise 2 when `POST /api/dev/evict` calls `state.abort()`.
- [click] Every Durable Object span fades into a dashed ghost outline, `activatePoll` included, with `Never exported`.
  - Two reasons nothing from the Durable Object reaches the backend:
    - Effect's `OtlpTracer` queues a span for export only inside `end()`, so an open `PollTimer.run` is never sent.
    - Alchemy creates exporters per event with a 1-hour export interval and flushes them when the event's scope closes. Because `state.waitUntil` held that scope open, eviction kills the call before any flush happens.
  - Measured under `pnpm dev` with `state.abort()`: every Durable Object span and log vanishes, including `activatePoll` and `TimedPolls.start` even though both finished long before eviction.
- [click] Two callouts appear: `Exported` on the Worker row and `Nothing from the Durable Object` underneath it.
  - The Worker's HTTP request is its own event with its own exporters, and it finished normally.
  - In Tempo, you see `POST /api/facilitator/polls/:pollId/timer` with only `Auth.facilitator` under it and no `TimedPolls.start`. That looks identical to a run still waiting, and TraceQL cannot query for a missing child span.
- [click] A `Metrics` panel fades in below with `workshop.timed_polls.started` at `12` and `workshop.timed_polls.closed` at `11`.
  - Counters live in the metrics backend, not the trace backend. `started` increments before the sleep; `closed` increments after delivery finishes.
  - Healthy lines climb together; here `closed` flattens while `started` keeps rising. With no timer waiting and zero failures, `12` against `11` proves a run disappeared. Exercise 2 also adds `workshop.timed_polls.failed`, making the full rule `started = closed + failed`.
  - `12` and `11` are illustrative counts, not a live capture.
  - Production caveat if asked: in local dev, `started` survives eviction because Worker and Durable Object share one isolate and metrics registry. Deployed on Cloudflare, they run in separate isolates, so an unflushed `started` increment can vanish with the Durable Object too.
  - If asked whether any tool shows in-progress spans: Pydantic Logfire sends a placeholder "pending span" on start, which is not part of OTLP and not what this stack does.

→ If counters catch what traces miss, which metric instruments does Effect give us?
-->
