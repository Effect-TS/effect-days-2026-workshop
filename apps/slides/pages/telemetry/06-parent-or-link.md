---
clicks: 1
class: code
---

<div class="eyebrow">Hierarchy by default</div>

# Parent or link?

<ParentLinkWall :step="$clicks" />

<!--
- Parenting breaks down on fan-out: one vote turns into `1 trace · 200+ spans` scrolling off the bottom.
  - Bar colours encode which process ran each span: violet for Browser, orange for Worker, blue for Durable Object.
  - Top four rows are the vote: `web.Respond`, named by Effect UI after the `Command` key in `apps/workshop/src/web/pages/join/commands.ts`, the browser's `PUT /api/participant/polls/:pollId/response`, the Worker's `PUT`, and `WorkshopRoom.respond` in the Durable Object.
  - Around `150 ms`, `LiveUpdates.flush` reads `WorkshopRoom.getResults` and broadcasts to every open browser.
  - Parenting the flush under the vote and every `web.LiveStream.received` under the flush puts 200 children in one trace, burying the actual vote at the top.
- [click] The header flips to `202 traces`, and the wall splits into separate trace cards linked by coloured pills, with every bar staying at the same timestamp.
  - Card 1, emerald `trace 9d1b`: the vote ends as soon as `WorkshopRoom.respond` commits, never waiting for browsers. SQL spans are left off here for clarity.
  - Card 2, amber `trace e4c2`: `LiveUpdates.flush` runs 150 ms later as its own root with `WorkshopRoom.getResults` under it. The emerald pill `link 9d1b WorkshopRoom.respond +2` shows it linked to three votes in the same batch via `root: true` and `links` in `apps/workshop/src/server/LiveUpdates.ts`.
  - Cards 3 to 5, grey `3f80`, `b51a`, `06ce`, plus `197 more`: each browser's `web.LiveStream.received` is a one-span root trace with an amber pill `link e4c2 LiveUpdates.flush`, built by `senderLinks` in `apps/workshop/src/web/services/LiveStream.ts`.
  - Two clicks, amber then emerald, take you from any browser back to the vote that triggered it, while every trace stays short.
- Rule of thumb: parent when the caller waits, link on push or fan-out.
  - Request/response hops like browser HTTP and Durable Object RPC stay parented because the caller's span stays open the whole time.
  - Fan-out and delayed batches start a new root with links.
- Third case: services you do not own, such as Slack.
  - Do not leak internal trace ids to third parties.
  - Effect gives you two Context references in `HttpClient`:
    - `Tracer.DisablePropagation` set to `true` skips the `HttpClient` client span and omits outbound headers. Alchemy's RPC stub checks it too in `RpcTraceContext.ts` and appends nothing.
    - `HttpClient.TracerPropagationEnabled` set to `false` keeps the `HttpClient` client span in your trace and drops only the outbound `traceparent` and `b3` headers.
  - Note for Exercise 2: `ResultsSink.layerWebHook` leaves propagation on because `POST /api/dev/webhook` belongs to this app. A production webhook sink calling Slack would turn it off.

→ That is the span hierarchy. Next, what a trace cannot show you at all.
-->
