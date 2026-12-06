---
clicks: 1
class: code
---

<div class="eyebrow">Hierarchy by default</div>

# Background work gets its own root

<BackgroundRootThread :step="$clicks" />

<!--
- Starting a Timed Poll forks `PollTimer.run` with `state.waitUntil`, leaving a 60-second child under a 10 ms request.
  - The Facilitator RPC call reaches `TimedPolls.start` on `fiber #1`, measured at 9 to 24 ms under `pnpm dev`, forks `PollTimer.run` onto `fiber #2` with `state.waitUntil`, and returns right away.
  - Because `waitUntil` forks from the RPC fiber, `PollTimer.run` inherits `TimedPolls.start` as its parent, and `ResultsSink.deliver` lands 60 seconds later inside `trace 4bf92f35…4736`.
  - The amber callout names the problem: `a 10 ms request with a 60 s child`. A child bar running 6,000 times past its parent tells the wrong story because nobody waited a minute.
- [click] Amber `✕ root: true` snaps the thread; `PollTimer.run` drifts right as `new root trace 7d02b6e1…3c95`, tied back by a dashed amber `link`, and the `Effect.withSpan` snippet appears on the left.
  - `root: true` ignores `Tracer.ParentSpan` in `Context` and starts a new trace.
  - `links: [{ span: request, attributes: {} }]` records a causal pointer back to the span that triggered the job.
  - A span link stores the target span's trace id, span id, and optional attributes without making it a parent. In Grafana Tempo, links show up as clickable entries so you jump between the run and the starting request in one click.
  - Rule of thumb: parent when the caller waits, start a new root with a link when the work outlives its caller.
- Real usage in this app and in Exercise 2: `LiveUpdates.flush` and `PollTimer.run`.
  - In `apps/workshop/src/server/LiveUpdates.ts`, `LiveUpdates.flush` uses `root: true` and links to every change in its batch, using the spans `LiveUpdates.record` captured.
  - Pair `root: true` with `Telemetry.detached` from `apps/workshop/src/server/Telemetry.ts`. It clears `References.TracerSpanAnnotations`, `References.TracerSpanLinks`, and `References.CurrentLogAnnotations`, and resets `CurrentActor` to `"system"`, so one participant's vote does not tag the whole flush.
  - In Exercise 2, you give `PollTimer.run` `root: true`, a link back to the starting request, and `Telemetry.detached`.
- Runtime caveat measured under `pnpm dev`: hand background work to `state.waitUntil`, not a bare `Effect.forkDetach`.
  - Alchemy builds OTLP exporters per event with a 1-hour export interval and flushes them when the event's scope closes.
  - With a bare `Effect.forkDetach`, the timer ran to the end, yet every span and log produced after the RPC returned disappeared silently because that event's exporters had already closed.
  - With `state.waitUntil`, which `WorkshopObject` passes to `LiveUpdates` and `TimedPolls`, the event's scope and exporters stay open until the background work settles.
  - Tradeoff to remember for Exercise 2: every span and log arrives in one batch when the timer ends, even spans from the first millisecond, which is why Exercise 2 uses a 10-second timer.

→ A new root inside one process is the easy case. What happens when a trace crosses the network?
-->
