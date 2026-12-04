---
clicks: 1
class: code
---

<div class="eyebrow">Hierarchy by default</div>

# Background work gets its own root

<BackgroundRootThread :step="$clicks" />

<!--
- A Facilitator starts a Timed Poll. The RPC call reaches the Durable Object, which forks PollTimer.run with state.waitUntil and returns. The call took 20 milliseconds.
- waitUntil forks, and a fork inherits the current span. So PollTimer.run is a child of a call that ended long ago, and deliver lands under it a minute later. In a trace viewer that's a 20 ms bar with a child running 3,000 times past its end. The trace is technically connected and tells you the wrong story: the request didn't take a minute, and nobody waited for the run.
- [click] So we cut the thread, on purpose. Effect.withSpan with root: true ignores the parent in the Context and starts a new trace: the new colour. links ties a knot back to the span that caused it.
- What a link is: a reference from one span to another span, which can be in another trace. It carries that span's trace id and span id, and optionally attributes of its own. It doesn't make a parent: the run is the root of its own trace, with its own length. The link just says "this was caused by that".
- What it buys you in practice. From the run's trace you can jump to the request that started it. From the request you can find what it set off. Backends like Grafana Tempo show links on the span as clickable references, so it's one click either way, not a hunt by timestamp.
- The rule of thumb: if it outlives its caller, it's a new trace with a link. A parent is for work the caller waits for.
- In the app, LiveUpdates.flush is a root span with one link per change in its batch. Each change captured its span when it was recorded. Telemetry.detached also clears what the flush's fiber inherited: span annotations, links, log annotations and the actor, so a flush started by one participant's vote isn't tagged with that participant.
- In Exercise 2 you'll do the same for the Timed Poll: run gets root: true and a link back to the starting request.
- One more thing, and we measured it under pnpm dev: hand background work to the runtime, or its telemetry vanishes. Alchemy builds the exporters for each event and flushes them when the event's scope closes. A timer started with a bare Effect.forkDetach ran to the end, but every span and log it made after the RPC call returned was silently dropped, because the call's exporters had already closed.
- Started with state.waitUntil, which is what LiveUpdates' schedule option does in WorkshopObject, the call's scope and exporters stay open until the work settles, and everything arrives. The cost: it all arrives at once when the timer ends, including spans that ended in the first millisecond. That's why the exercises use short timers.

→ A new root inside one process is the easy case. What about when the work crosses the network?
-->
