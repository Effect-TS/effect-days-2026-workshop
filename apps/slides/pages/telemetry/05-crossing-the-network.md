---
clicks: 3
class: code
---

<div class="eyebrow">Hierarchy by default</div>

# Carrying a trace across the network

<NetworkHopLanes :step="$clicks" />

<!--
- One live-results request for poll 7 crosses three processes: Browser, Worker, and Durable Object.
  - Starts in the top `Browser` band under `trace 7a3f…` with root span `web.LiveStream.connect` and child `HttpClient` span `GET /api/live/polls/:pollId`.
  - HTTP spans use the route template instead of `/api/live/polls/7`, so no poll id lands in a span name.
  - Every hop carries the same W3C `traceparent` string: `00-<trace id>-<parent id>-01`.
  - The emerald trace id is 32 hex characters in real traffic and never changes across processes. The blue parent id is 16 hex characters and changes to the sending span's id on each hop. Dimmed `00` is the version and `01` is the sampled flag, written `00` when unsampled; this app never samples down, so it is always `01`.
- [click] The `Worker` band appears with `GET /api/live/polls/:pollId` nested under the browser's `GET`, joined by a solid blue `HTTP header` arrow.
  - Effect handles both sides.
  - `HttpClient` writes `traceparent: 00-7a3f…-a1c4…-01` using `HttpTraceContext.toHeaders`, plus a compact Zipkin `b3` header with the same ids. The browser's `GET` bar reveals its span id `a1c4…`.
  - Worker middleware calls `HttpTraceContext.fromHeaders`, reading `traceparent` first with fallbacks to `b3` and `x-b3-*`, and builds a `Tracer.ExternalSpan` parent.
  - `apps/workshop/src/server/HttpTracing.ts` applies the same `GET /api/live/polls/:pollId` template on the server and disables tracing on `/api/otlp` via `HttpMiddleware.TracerDisabledWhen`, so exporting browser telemetry does not create more telemetry.
- [click] The `Durable Object` band appears with `LiveUpdates.subscribe` nested under the Worker's `GET`, joined by a solid blue `RPC last argument` arrow.
  - The Worker calls `stub.subscribePoll(7)` over native Cloudflare RPC, which has no headers.
  - Alchemy handles it in `.repos/alchemy-effect/packages/cloudflare/src/Workers/internal/RpcTraceContext.ts`: the stub appends `{ "~alchemy/traceparent": "00-7a3f…-5e9b…-01" }` as a trailing argument, and the Durable Object strips it before our method sees the arguments.
  - Worker's `GET` bar reveals `5e9b…`: same emerald trace id `7a3f…`, new blue parent id `5e9b…`.
- [click] A second `Browser` band appears at the bottom with grey root span `web.LiveStream.received`, joined by a dashed blue `SSE message field` arrow and labeled `new trace · link → c27f…`.
  - The Worker answers the `GET` with Server-Sent Events and forwards snapshots streamed from the Durable Object.
  - Nothing propagates traces over SSE for us, so we added an optional `traceparent` field to live messages in `packages/domain/src/Live.ts`, filled on the server by `Telemetry.currentTraceparent`.
  - `LiveUpdates.subscribe` writes the first snapshot inside span `c27f…`, carrying `00-7a3f…-c27f…-01`. Later pushes after a vote come from `LiveUpdates.flush`, which is its own root, so they carry the flush's trace instead.
  - In `apps/workshop/src/web/services/LiveStream.ts`, `senderLinks` parses `traceparent` with `HttpTraceContext.w3c` and attaches it as a link on `web.LiveStream.received` with `root: true`, so the row stays grey with no tree line.
- Takeaway: any channel that can carry a string can carry a trace.
  - Writing hop three in a few lines proves there is no magic in hops one and two.
  - Exercise 2 leans on hop one: `ResultsSink.layerWebHook` posts to `POST /api/dev/webhook` with `HttpClient`, so the receiver's spans land inside each `ResultsSink.deliver` attempt with no extra code.

→ Why does the browser link to that last hop instead of parenting on it?
-->
