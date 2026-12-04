---
clicks: 1
class: code
---

<div class="eyebrow">Hierarchy by default</div>

# Parent or link?

<ParentLinkWall :step="$clicks" />

<!--
- Two ways to connect spans: parent or link
  - Parent puts the new span inside the caller's trace as its child
  - Link starts a new trace and records a pointer back (span id and trace id), shown as a clickable "Links" entry in the viewer
- Use a parent for request/response where the caller waits
  - Covers the browser HTTP request and DO RPC call (every hop on the last slide except the push)
  - Caller's span stays open the whole time, so callee spans fit inside it and cost nothing
- Why parents break down on a push
  - One vote: web.Respond Command (Effect UI names a Command's span after its key), PUT client span, Worker's PUT server span, and WorkshopRoom.respond in the DO
  - Same route name on both PUT spans and same colours as the last slide
  - LiveUpdates.flush reads WorkshopRoom.getResults and broadcasts to every open browser
  - Parenting hangs the flush off the vote and every browser's received span off the flush
  - 200 people in the room means 200 children: trace scrolls forever and the vote is three rows lost at the top
- [click] What the app actually does: separate traces connected by links
  - Same spans at the same times; they just stopped sharing one trace
  - Vote's trace is short and ends when the transaction commits, never waiting for browsers to see it (sql.execute spans omitted; same shape)
  - Visual key: each card is one trace with its id and colour swatch on the right (vote emerald, flush amber, browsers grey)
  - Links are the pills to the left of a bar, pointing back in time in the target trace's colour
  - LiveUpdates.flush runs 150 ms later after the batch window as its own root, with WorkshopRoom.getResults as its child
  - Flush links to every vote in its batch ("+2" means three votes landed together; root: true plus links in LiveUpdates.ts)
  - Each browser's web.LiveStream.received is a one-span root trace with an amber link to the flush
  - senderLinks in LiveStream.ts reads the traceparent field added on the last slide as a link instead of a parent
  - Two clicks (amber then emerald) get you from any browser back to the causing vote, while every trace stays a few spans long
- The rule: parent if the caller waits, link for push or fan-out
- Third case: services we don't own
  - Tracer.DisablePropagation is a Context reference, false by default
  - Providing true makes HttpClient skip the client span and omit traceparent; Alchemy's RPC stub checks it too and appends nothing
  - Slack doesn't need our trace ids and we don't want to hand them out; use this for the Slack call in Exercise 2's webhook sink

→ That's the hierarchy. Now: what a trace can't show you.
-->
