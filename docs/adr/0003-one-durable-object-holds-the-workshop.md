# One SQLite-backed Durable Object holds the whole Workshop

All Workshop state (**Presentations**, **Polls**, **Responses**, the **Active Poll**, **Embed Keys**) and every live WebSocket lives in a single SQLite-backed Durable Object, addressed by a fixed name and given a Western Europe location hint for the venue in Livorno. The Worker in front is stateless: it serves the frontend, checks who is calling, and forwards to the Durable Object. With one object, there is one source of truth for which **Poll** is active, writes from ~80 phones are local SQLite inserts, and results fan out over hibernatable WebSockets without a second store to keep in sync.

## Considered Options

- **D1 (with or without a Durable Object for fan-out).** We used D1 for the registration app. Live fan-out still needs a Durable Object, so D1 would add a network hop per write and split **Poll** status across two stores, for a few hundred rows.
- **One Durable Object per Poll.** Phones would reconnect on every **Poll** change, and something would still have to coordinate the **Active Poll**.
- **Server-Sent Events or polling instead of WebSockets.** An open SSE stream keeps the object in memory (no hibernation), and polling adds latency on the projector.

## Consequences

- Responses are submitted over HTTP and stored as upserts, so retries on flaky wifi are harmless. WebSockets only carry full result snapshots from the server, throttled to a few per second, so a reconnecting client resynchronises by receiving the next snapshot.
- A redeploy drops every open WebSocket. Clients reconnect on their own, and we chose not to freeze deploys on the Workshop day.
