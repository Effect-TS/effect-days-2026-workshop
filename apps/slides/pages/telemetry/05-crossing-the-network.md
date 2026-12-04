---
clicks: 3
class: code
---

<div class="eyebrow">Hierarchy by default</div>

# Carrying a trace across the network

<NetworkHopLanes :step="$clicks" />

<!--
- One request across all three processes: browser, Worker, Durable Object
  - Each process is a band on the left; here a browser opens live results for poll 7
  - Starts in the browser with root span web.LiveStream.connect, then HttpClient span GET /api/live/polls/:pollId
  - HTTP spans use method and route template, never the real path, so no id ends up in a span name
  - Emerald id at the top is the trace id (every green bar belongs to it); left lines show the span tree crossing processes
  - Every span has its own id, shown on its bar once it sends a hop
- Every hop carries the same W3C traceparent string
  - Format: 00, trace id, parent id, 01, joined by dashes
  - Trace id says which trace the new span belongs to; parent id says which sending span it hangs under (shortened here; really 32 and 16 hex characters)
  - Dimmed parts: version 00 in front, sampled flag at the end (Effect writes 01 when sampled, 00 when not; we never turn sampling down, so always 01)
- [click] Hop one: browser to Worker, over HTTP, in a traceparent header
  - Effect does both ends
  - HttpClient writes it with HttpTraceContext.toHeaders, plus a b3 header (same ids, compact Zipkin format)
  - Worker middleware reads traceparent (falls back to b3) as an ExternalSpan and parents the request span on it
  - Server uses the same route template (HttpTracing.ts), so both sides share the name GET /api/live/polls/:pollId
  - On the wire: trace id 7a3f (emerald) and parent id a1c4 (blue, browser's GET)
  - Blue arrow shows the carrier on the left and nests Worker's GET under browser's GET
  - Exception: the /api/otlp relay route stays untraced so exporting browser telemetry doesn't create more telemetry
- [click] Hop two: Worker to Durable Object, over native Cloudflare RPC
  - Worker calls stub.subscribePoll(7); a method call has no headers
  - Alchemy's stub appends a trailing argument: an object with single key "~alchemy/traceparent" holding the string
  - Durable Object strips that last argument before our method sees it and parents the call on it (RpcTraceContext.ts in Alchemy's Cloudflare package)
  - LiveUpdates.subscribe lands under the Worker's GET
  - Same trace id 7a3f, new parent id 5e9b (Worker's GET): trace id never changes across processes, parent id changes to the sender on every hop
- [click] Hop three: Durable Object back to browser, pushed over SSE
  - Worker answers the GET with a Server-Sent Events response and forwards live messages streamed back from the DO's RPC call
  - Nobody propagates traces over SSE for us, so we wrote it: optional traceparent field in packages/domain/src/Live.ts, filled on the server by Telemetry.currentTraceparent
  - First message is written inside LiveUpdates.subscribe, carrying trace id 7a3f and subscribe's span id c27f
  - Browser doesn't continue the trace: each message starts root span web.LiveStream.received in a grey trace
  - The two ids become a link back to c27f (senderLinks in LiveStream.ts; dashed arrow, no tree line)
  - Later messages after a vote come from LiveUpdates.flush, which is its own root, so they carry the flush's trace instead
- Takeaway: any channel that carries a string can carry a trace
  - Writing hop three by hand in a few lines shows there's nothing magic in the first two
  - Exercise 2 leans on hop one: webhook delivery is an HttpClient call, so receiver spans land inside each delivery attempt with no extra code

→ Why does the browser link to that last one instead of parenting on it?
-->
