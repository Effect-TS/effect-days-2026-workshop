---
clicks: 1
class: code
---

<div class="eyebrow">Hierarchy by default</div>

# Background work gets its own root

<BackgroundRootThread :step="$clicks" />

<!--
- Starting a Timed Poll forks background work with state.waitUntil
  - Facilitator's RPC call reaches the Durable Object, forks PollTimer.run with state.waitUntil, and returns in about 10 ms
  - Because waitUntil forks, it inherits the current span
  - PollTimer.run becomes a child of a finished call, with deliver landing a minute later
  - Viewer shows a 10 ms bar with a child running 6,000 times past its end: connected, but the wrong story since nobody waited a minute
- [click] Cut the thread on purpose with root: true and links
  - Effect.withSpan with root: true ignores the parent in Context and starts a new trace (the new colour)
  - links ties back to the span that caused it
- What a span link is and what it buys you
  - A reference from one span to another, even in another trace, carrying its trace id, span id and optional attributes
  - Does not make a parent: the run is root of its own trace with its own length, and the link says "this was caused by that"
  - Backends like Grafana Tempo show links as clickable references: one click from run to request or back, no timestamp hunt
- Rule of thumb: parent when waiting, root and link when outliving
  - A parent is for work the caller waits for; if it outlives its caller, start a new trace with a link
- How this app uses it in LiveUpdates and Exercise 2
  - LiveUpdates.flush is a root span with one link per change in its batch, each captured when recorded
  - Telemetry.detached also clears inherited span annotations, links, log annotations and the actor, so one participant's vote doesn't tag the whole flush
  - In Exercise 2, give PollTimer.run root: true and a link back to the starting request
- Runtime caveat (measured under pnpm dev): hand background work to the runtime
  - Alchemy builds exporters per event and flushes them when the event's scope closes
  - With a bare Effect.forkDetach, the timer ran to the end, but every span and log after the RPC returned was silently dropped because the exporters had already closed
  - With state.waitUntil (what LiveUpdates' schedule option uses in WorkshopObject), the call's scope and exporters stay open until the work settles
  - Cost: everything arrives at once when the timer ends, including spans from the first millisecond, which is why exercises use short timers

→ A new root inside one process is the easy case. What about when the work crosses the network?
-->
