---
clicks: 1
class: code
---

<div class="eyebrow">Hierarchy by default</div>

# Parent or link?

<ParentLinkWall :step="$clicks" />

<!--
- There are two ways to connect one span to another. A parent puts the new span inside the caller's trace, as its child. A link starts a new trace and records a pointer back to the span that caused it: a span id and a trace id, which a trace viewer shows as a clickable "Links" entry on the span.
- Use a parent for request and response, where the caller waits for the answer. That's the HTTP request from the browser and the RPC call into the Durable Object, every hop of the last slide except the push. The caller's span is open the whole time, so the callee's spans fit inside it. That's what we've had all along, and it costs nothing.
- Here's what happens if we use parents for a push as well. One vote: the browser's web.Respond Command (Effect UI names a Command's span after its key), its PUT client span, the Worker's PUT server span with the same route name, and WorkshopRoom.respond in the Durable Object. Same colours as the last slide. LiveUpdates.flush reads the new results (WorkshopRoom.getResults) and broadcasts them, and every open browser receives them. With parents, the flush hangs off the vote and every browser's received span hangs off the flush. Two hundred people in the room means two hundred children. The trace scrolls forever and the vote is three rows lost at the top.
- [click] This is what the app really does, with the same spans at the same times. Nothing moved sideways; they just stopped sharing one trace.
- The vote's trace is short and ends when the transaction commits. It doesn't wait for anyone to see the result. (The slide leaves out the sql.execute spans under each room call; they don't change the shape.)
- Each card is one trace, and its id sits on the right with a colour swatch: the vote's trace is emerald, the flush's amber, each browser's grey. A link is the pill just before a span's bar, in the colour of the trace it points to. Links point back in time, so they sit to the left.
- LiveUpdates.flush is its own root, in its own trace. It runs 150 ms later, after the batch window, reads the results as its child, and has a link to every vote in its batch. That's the "+2" on its pill: here three votes landed in the same window. The code is the flush in LiveUpdates.ts: root: true, and links built from the span that recorded each change.
- Each browser's web.LiveStream.received is its own root too: a trace of one span, with one amber link, to the flush that sent the message. That's senderLinks in LiveStream.ts. It reads the traceparent field off the message, the one we added on the last slide, and turns it into a link instead of a parent.
- So a browser reaches the vote through two links, amber then emerald: received links to the flush, the flush links to the vote. Click through them in the viewer and you get from any one browser back to the vote that caused its update, while every trace stays a few spans long.
- The rule: if the caller waits, parent. If it's push or fan-out, link.
- One more case: services we don't own. Tracer.DisablePropagation is a Context reference, false by default. Provide it as true around a call, and HttpClient makes no client span for it and sends no traceparent header. Alchemy's RPC stub checks it too and appends nothing. Slack doesn't need our trace ids, and we don't want to hand them out. That's how the webhook sink in Exercise 2 should call Slack.

→ That's the hierarchy. Now: what a trace can't show you.
-->
