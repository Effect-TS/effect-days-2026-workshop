---
clicks: 3
class: code
---

<div class="eyebrow">Hierarchy by default</div>

# Carrying a trace across the network

<NetworkHopLanes :step="$clicks" />

<!--
- So far every trace stayed inside one process. This app runs in three places: the browser, the Worker and the Durable Object, each a band named on the left. Here's one request crossing all three: a browser opening the live results for poll 7.
- It starts in the browser. The live stream opens a root span, web.LiveStream.connect, and HttpClient makes a client span under it, GET /api/live/polls/:pollId: an HTTP span is named after its method and route template, never the real path, so no id ends up in a name. That's the trace named at the top: its id is the emerald one, and every green bar belongs to it. The lines on the left are the span tree: each span hangs under the one above it, and the tree keeps going as the request crosses into the next place. Every span has its own id too; a span's id shows up on its bar once it sends a hop.
- To continue a trace on the other side of a hop, the receiver needs two ids, and the sender writes both into whatever the channel can carry. Every hop here uses the same W3C traceparent string: 00, then the trace id, then the parent id, then 01, joined by dashes. The trace id says which trace the new span belongs to. The parent id says which span it hangs under: the span that sent the hop. The slide shortens both ids; the real ones are 32 and 16 hex characters.
- The two dimmed parts are the version in front (always 00) and the flags at the end. The flags hold one bit, "sampled". Effect writes 01 when the span is sampled and 00 when it isn't, and we never turn sampling down, so here it's always 01.
- [click] Hop one, browser to Worker, is HTTP, so the string goes in a header named traceparent. Effect does both ends. HttpClient writes the client span with HttpTraceContext.toHeaders, which also sends a second header, b3: the same ids in the compact B3 format Zipkin-style systems read. On the Worker the server middleware reads traceparent back (falling back to b3 if it is missing) as an ExternalSpan and parents the request span on it. The server names its span from the same route template, so it's GET /api/live/polls/:pollId too (HttpTracing.ts): both sides of a request share a name.
- Look at the two ids on the wire. The trace id is the emerald 7a3f, the same as the trace at the top. The parent id is a1c4, in blue, the id now on the browser's GET bar. The blue arrow runs from that bar, past the string, into the Worker's span; the carrier is named on its left. On the tree, the Worker's GET now sits under the browser's GET. So the Worker writes into the same trace, under the exact span that called it.
- The one route left untraced is the /api/otlp relay that forwards the browser's telemetry, so exporting telemetry doesn't make more telemetry.
- [click] Hop two, Worker to Durable Object, is native Cloudflare RPC: the Worker calls stub.subscribePoll(7). A method call has no headers. Alchemy's stub appends one more argument to the call, an object with a single key, "~alchemy/traceparent", holding the same string. In the Durable Object, Alchemy takes the last argument off before our method sees it and parents the call on it (RpcTraceContext.ts in Alchemy's Cloudflare package). LiveUpdates.subscribe lands under the Worker's GET.
- Same trace id again, 7a3f. The parent id changed to 5e9b, the Worker's GET, because that's the span that made the call. That's the whole rule: the trace id never changes, so all three processes write into one trace, and the parent id changes on every hop, because it's always the sender.
- [click] Hop three goes back the other way, and it's a push. The Worker answers the GET with a Server-Sent Events response and holds it open. The Durable Object streams live messages back through the RPC call, and the Worker writes each one into that response as it arrives.
- Nobody carries a trace over SSE for us, so we wrote this hop. Every live message has an optional field named traceparent, declared in the schema in packages/domain/src/Live.ts, holding the same string. On the server, Telemetry.currentTraceparent fills it from the current span. The first message is written inside LiveUpdates.subscribe, so it carries our trace id and subscribe's span id, c27f.
- But look where it lands. The browser doesn't continue the trace here. Each message gets its own root span, web.LiveStream.received, in a trace of its own, and the two ids become a link back to the sender instead of a parent (senderLinks in LiveStream.ts). That's the dashed arrow and the grey last row: a new trace, with a link to c27f, and no tree line running into it. The next slide is about why.
- Later messages, the ones sent after a vote, are written by LiveUpdates.flush, which is its own root, so they carry the flush's trace instead of this one.
- The takeaway: if a channel can carry a string, it can carry a trace. We wrote the third hop by hand in a few lines, which shows there's nothing magic in the other two.
- Exercise 2 leans on the first hop: the webhook delivery is an HttpClient call, so the receiver's spans land inside each delivery attempt without extra code.

→ Why does the browser link to that last one instead of parenting on it?
-->
