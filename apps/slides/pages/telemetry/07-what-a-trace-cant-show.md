```yaml
clicks: 4
class: code
```

<div class="eyebrow">Metrics</div>

# What a trace can't show you

<GhostRunWaterfall :step="$clicks" />

<!--
- Same Timed Poll as the waterfall from the start of the lecture, but this time the Durable Object goes away in the middle of the wait. The Worker's POST came in and made its RPC call to the WorkshopObject. In the Durable Object, PollTimer.run has started, activatePoll has run and ended (16 ms), and the timer is sleeping for 60 seconds. closePoll, getResults and deliver haven't happened yet, which is why they're dim.
- [click] The Durable Object is evicted. A deploy, a crash, or in the exercise, state.abort() behind a dev-only route. PollTimer.run is still open when it happens.
- [click] Here's what reaches the backend from the Durable Object: nothing. Two reasons.
- First, a span is queued for export when it ends. Effect's OtlpTracer hands it to the exporter in end(), and the export interval only batches spans that already ended. PollTimer.run never ended, so it's never sent.
- Second, in this app Alchemy builds the exporters per event and flushes them when the event's scope closes. The timer runs under state.waitUntil, which holds the starting call's scope, and its exporters, open until the timer ends. The eviction means that never happens, so the call never flushes: every span and log the Durable Object produced for it is gone. That includes activatePoll, which ended long before the eviction. Its span was sitting in the exporter, waiting for a flush that never came. We measured this under pnpm dev with state.abort().
- [click] The Worker's side is exported. The Worker's request is its own event, with its own exporters, and that event finished normally, so its POST span reaches the backend.
- So what the backend shows is a request whose RPC call has nothing under it. That looks exactly like a call that's still running. Nothing in the trace marks the run as dead; you'd have to already know to go looking for it.
- [click] Under the trace, a different signal: the metrics strip, two counters from the metrics backend rather than the trace backend. workshop.timed_polls.started goes up by one when a Timed Poll run starts, before the sleep. workshop.timed_polls.closed goes up by one when the run finishes and closes the poll. They count every run, not this one: over the whole room, 12 runs started and 11 closed. In a healthy room the two lines move together, except for runs still sleeping right now; the sparklines show closed flattening while started keeps climbing.
- So started 12, closed 11, with no timer still waiting, is a positive signal that a run disappeared. You didn't need to know which run to look for: the numbers tell you one exists, and then you go find its trace. In the spike, after aborted runs, the metrics store showed 6 started against 2 finished.
- Caveat: in dev the counters survive because the Worker and the Durable Object share one isolate and one metrics registry. Deployed, they're separate isolates, so a started increment the Durable Object hadn't flushed yet dies with it.
- If someone asks: some tools do show in-progress spans. Pydantic Logfire sends a placeholder "pending span" when a span starts. That's not part of OTLP, and it's not what this stack does.

→ So which instruments do we have for questions like this?
-->
