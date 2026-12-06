# Lecture 3: Closing the runtime gap

The telemetry lecture of the [afternoon session](../README.md) (15:05 to 15:20, 15m), and the setup for Exercise 2. Status: slides 0 to 11 are drafted in the deck (see [As built](#as-built)); Exercise 2 is built on `exercise/2-telemetry` and `exercise/2-telemetry-solution` (see [branches.md](../branches.md)).

**Thesis:** a trace explains _why_ one run went wrong; a metric shows _that_ something is wrong, including work that never finished. Effect gives you a good span hierarchy almost for free, as long as you name spans at the right boundaries, give background work its own root and carry the trace across every network hop.

**What participants leave with:** the four techniques that keep a trace tree readable without hand-written span plumbing, the recipe for carrying a trace across any channel, and the habit of writing a service's invariants as metrics so an agent can check them.

## Running order and time budget

| #  | Slide                                     | Part         | Time | Visual                    |
| -- | ----------------------------------------- | ------------ | ---- | ------------------------- |
| 0  | Closing the runtime gap (hero)            |              | 0:30 | exists                    |
| 1  | The trace writes itself                   |              | 2:00 | exists (`TraceWaterfall`) |
| 2  | Name the boundary, not the plumbing       | A: hierarchy | 1:00 | yes                       |
| 3  | The parent lives in the fiber             | A            | 1:30 | yes                       |
| 4  | Background work gets its own root         | A            | 1:30 | yes                       |
| 5  | Crossing the network                      | A            | 2:30 | yes, the centrepiece      |
| 6  | Parent or link?                           | A            | 1:00 | yes                       |
| 7  | What a trace can't show you               | B: metrics   | 1:30 | yes                       |
| 8  | Five instruments, five questions          | B            | 1:00 | optional                  |
| 9  | Write the invariant as metrics            | B            | 1:30 | yes                       |
| 10 | Labels are dimensions, ids are attributes | B            | 1:00 | yes                       |
| 11 | The agent's loop: metric, trace, log      | B            | 1:30 | yes                       |
| 12 | Exercise 2 kickoff and instructions       |              | 0:30 | no                        |

That adds up to about 17 minutes, two over the slot. Candidates to cut, in order: fold slide 6 into the notes of slide 5, fold slide 8 into slide 9 (introduce each instrument as the invariant needs it), shorten slide 1 to the root span and the retry.

## Slides

### 0. Closing the runtime gap (exists)

Hero. Static checks and fast tests caught a lot in Exercise 1; they can't catch what only happens at runtime.

### 1. The trace writes itself (exists)

`TraceWaterfall`, five clicks: one run of the Timed Poll. One `Effect.fn` name and one attribute give the whole tree; `WorkshopRoom`'s spans nest for free; `Effect.sleep` leaves a gap; the failed delivery is red with its error tag; the retry is its own span. Keep the gap and the retry in mind: both come back on slides 7 and 9.

### Part A: a good hierarchy by default

#### 2. Name the boundary, not the plumbing

- `Effect.fn("Service.method")` on every service method; `Effect.fnUntraced` for the helpers inside it.
- The tree then shows the steps a reader would name. `WorkshopRoom.activatePoll` is traced; `LiveUpdates.report` and `WorkshopObjectClient.forward` are not.
- Effect.fn also records the call site. In this Effect version it isn't a span attribute: it goes into the error's stack, which the OTLP exporter writes to a failed span's `exception.stacktrace`, so a failure points at the line that called it.
- SQL statements still get spans of their own from the SQL client (`sqlite`), hanging off the step that ran them. `fnUntraced` keeps helpers out of the trace, not the SQL.
- Tie back to Lecture 1: "every service method is an `Effect.fn`" is a convention a lint rule can hold, so the agent never has to remember it.

**Visual options:**

1. **Noise toggle.** The same Timed Poll run drawn twice in the `TraceWaterfall` style. Click 0 traces every helper: about 40 spans, a wall of grey. Click 1 switches the helpers to `fnUntraced` and the tree collapses to the six spans from slide 1, with the collapsed rows shrinking away rather than vanishing.
2. **Source to span.** Code on the left (`PollTimer.ts` and a slice of `WorkshopRoom.ts`), the span tree on the right. Each `Effect.fn("...")` name lights up and a line draws from it to the span it produced; `fnUntraced` helpers stay dim with no line. Same structure as `SourceTrace`.
3. **Zoom levels (3D).** The tree as three stacked translucent planes in CSS 3D: domain steps on top, helpers in the middle, SQL statements at the bottom. The camera starts looking straight down (only the top plane reads), then tilts to show the planes below, then flattens again. The point: `fnUntraced` keeps the lower planes out of the trace, not out of the code.

**Recommended:** 1. It's one click, the contrast is immediate and it reuses the slide 1 visual language.

#### 3. The parent lives in the fiber

- No span is passed as an argument. The current span is part of the fiber's context, and a forked fiber inherits it.
- Resolving dependencies in the layer constructor (Lecture 2) is what makes spans nest by _call_, not by where a service was built.
- How to break it: an `Effect.runPromise` inside a handler runs with an empty context, so it has no parent span and no tracer either. It falls back to Effect's built-in tracer, which exports nothing, so in this app those spans never reach the backend. (You'd only see an orphan trace if the inner run had a tracer of its own, e.g. a ManagedRuntime.) The fix is `Effect.runForkWith(yield* Effect.context())`, as `web/services/Telemetry.ts` does. It compiles either way, so the type checker can't catch it.

**Visual options:**

1. **The thread.** A fiber tree drawn top-down, with the current span as a coloured thread running through it. Each fork carries the thread into its child. On click, one branch calls `runPromise`: the thread is cut, the subtree drifts sideways and turns into its own small trace with a red "orphan" tag.
2. **Context beam (3D).** Fibers as horizontal discs stacked in depth; the span context is a vertical emerald beam that passes through every disc a fork created. The `runPromise` disc sits off the beam's axis, unlit.
3. **Two trace viewers side by side.** Left: one trace, correctly nested. Right: the same work with a nested `runPromise`, shown as two traces in the trace list, the second with no parent. Most literal; least memorable.

**Recommended:** 1. Slide 4 can reuse the same thread.

#### 4. Background work gets its own root

- A Timed Poll forked into the Durable Object's scope inherits the HTTP request's span, so a 60-second job hangs off a 20-millisecond request that ended long ago.
- `Effect.withSpan(name, { root: true, links })` starts a new trace and links back to what caused it. The real example is `LiveUpdates.flush`, which links to each change in its batch. `Telemetry.detached` also clears inherited annotations.
- Rule of thumb: if it outlives its caller, it's a new trace with a link.
- Hand background work to the runtime, or its telemetry vanishes. Measured under `pnpm dev`: a timer started with a bare `Effect.forkDetach` ran to the end, but every span and log it produced after the RPC call returned was silently dropped, because the call's exporters had already flushed and closed. Started with `state.waitUntil` (as `LiveUpdates` does through its `schedule`), the call's scope and exporters stay open until the work settles, and everything arrives. The cost: it all arrives at once when the timer ends, including spans that ended in the first millisecond.

**Visual options:**

1. **The overhang.** A timeline: the request span is a short bar; the background job, drawn as its child, stretches far past the parent's end and off the right edge of the slide. Click: the job lifts off into its own lane as a new root, and a dashed link arrow points back to the request.
2. **Two planes (3D).** Two trace planes at different depths; the job moves from the request's plane to its own, and the link becomes a beam between the planes.
3. **Same thread, cut on purpose.** Continue slide 3's thread: this time we cut it deliberately and tie a thin dashed knot (the link) between the ends. Contrast with slide 3's accidental cut.

**Recommended:** 1, with 3's language for the link if slide 3 uses the thread.

#### 5. Crossing the network: one recipe, three carriers

The recipe: serialize the current span as a W3C `traceparent`, carry it in whatever the channel has, rebuild it on the other side as an `ExternalSpan` and continue from there. The app has three hops, each with a different carrier:

| Hop                                  | Carrier                | Who does it                                                                                                                                                                                                              |
| ------------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Browser to Worker (HTTP)             | a header               | Effect: `HttpClient` writes it, the server middleware reads it. `HttpTracing.ts` names both sides `METHOD /route/:template`, and the `/api/otlp` relay isn't traced, so exporting telemetry doesn't make more telemetry. |
| Worker to Durable Object (RPC)       | a trailing argument    | Alchemy: native RPC has no headers, so the stub appends `~alchemy/traceparent` and the DO strips it (`RpcTraceContext.ts` in `.repos/alchemy-effect/packages/cloudflare/src/Workers/internal/`).                         |
| Durable Object to browser (SSE push) | a field in the message | Us: `traceparent` is in the live message schema (`packages/domain/src/Live.ts`), written by `Telemetry.currentTraceparent` and read in `web/services/LiveStream.ts`.                                                     |

The takeaway: if a channel can carry a string, it can carry a trace. The one hop we wrote by hand shows there's nothing magic in the other two.

The example is a browser opening live results (`GET /api/live/polls/7`), not a vote: the first SSE message is written by `LiveUpdates.subscribe` inside the same request, so the trace id really is the same on all three hops. After a vote, the message carries `LiveUpdates.flush`'s trace instead, a new root. And on the last hop the browser doesn't continue the trace: `web.LiveStream.received` is its own root with a link back (slide 6).

**Visual options:**

1. **Isometric map with a travelling packet (3D).** Three islands in CSS 3D isometric: Browser, Worker, Durable Object. A glowing packet travels between them, one hop per click. At each hop the packet's wrapper changes shape: an HTTP header tag, an extra argument tacked onto an RPC call, a field inside a JSON message. A trace id badge on the packet keeps the same colour the whole way. Final click: the camera pulls up and the three islands' spans snap into one waterfall below.
2. **Swimlanes with the passport.** A sequence diagram (reuse `SequenceDiagram`) with three lanes. Each arrow carries the `traceparent` string, split into its parts: `00`, the trace id, the span id, the flags. The trace id is highlighted in emerald and never changes; the span id is a different colour on every hop, because each hop's parent is the span that sent it. The carrier is labelled on each arrow.
3. **Stamped passport.** One close-up object: the `traceparent` as a passport. Each click stamps it at a border (HTTP, RPC, SSE) with the carrier named on the stamp; the trace id page never changes. A playful alternative to 2 that teaches the format just as well.

**Recommended:** 1 as the slide, with 2's split `traceparent` as a strip along the bottom so the format is still taught. This is the slide most worth the build time.

#### 6. Parent or link?

- Use a parent for request/response, where the caller waits: HTTP and RPC.
- Use a link for push and fan-out. One vote notifies every open browser, so `web.LiveStream.received` starts its own root and links back to the sender (`senderLinks` in `LiveStream.ts`). The sender is `LiveUpdates.flush`, which is itself a root linked to the changes (votes) in its batch, so a browser's span reaches the vote through two links. With parents instead, one vote would grow a trace with 200 children.
- `Tracer.DisablePropagation` turns propagation off for calls to services you don't own: Slack doesn't need your trace ids. That sets up the webhook sink.

**Visual options:**

1. **The wall vs the constellation.** Click 0: one vote span with 200 child spans under it, a trace that scrolls forever. Click 1: the children pop out into 200 tiny separate traces, each with a thin line back to the vote.
2. **Constellation (3D).** The vote as a bright star; each browser a small star in a slowly rotating field, joined by faint link threads. Pretty; best if slide 5 already set up a 3D scene.
3. **Two-column rule card.** "Waits for an answer → parent / Doesn't wait → link", with the app's hops sorted into the columns. Cheapest; works well if this becomes notes on slide 5.

**Recommended:** 1 if the slide stays; 3 if it folds into slide 5.

### Part B: metrics

#### 7. What a trace can't show you

- A span is queued for export when it _ends_. Effect's `OtlpTracer` pushes a span to its exporter in `end()`, and the export interval only batches spans that have already ended. In this app, Alchemy builds the exporters per event and flushes them when the event's scope closes (its interval is set to an hour). Open spans are never sent.
- The timer runs under `state.waitUntil` (slide 4), which holds the starting call's exporters open until the timer ends. So when the Durable Object is evicted mid-sleep, that call never flushes: every span and log the Durable Object produced for it is lost, including `activatePoll`, which ended long before the eviction. Measured under `pnpm dev` with `state.abort()`.
- The Worker is a separate event, so its span for the HTTP request does arrive. The backend shows the request with only its auth span under it, nothing from the Durable Object, which looks the same as a call that's still running. Nothing marks the run as dead; you'd have to already know to look for it.
- A `started` counter is incremented before the sleep and survives the run. `started > closed` is a positive signal that a run disappeared. Measured in the spike: after aborted runs, the metrics store showed `spike_started_total` 6 against `spike_finished_total` 2.
- Speaker note, if someone asks: some tools do show in-progress spans (Pydantic Logfire, for example, sends a placeholder "pending span" when a span starts). That isn't part of OTLP and isn't what this stack does.

**Visual options:**

1. **The ghost run.** The slide 1 waterfall again. Mid-gap, a "Durable Object evicted" flash, and every Durable Object span fades out, `activatePoll` included. Only the Worker's request bar is left, with nothing from the Durable Object under it. Beside it, two counter tiles: `started 12`, `closed 11`. The tiles are the only clear witness.
2. **Photo and tally.** A trace as a polaroid of one run and a metric as a tally sheet. The eviction burns the polaroid before it develops; the tally mark was made before the run began and is still there.
3. **Exported vs lost (3D).** Spans drawn as blocks travelling on a conveyor towards an "exporter" box; ended spans ride in, the evicted run's blocks drop off the belt into the dark. A counter on the side of the belt clicks up for every run that started.

**Recommended:** 1. It reuses slide 1's waterfall, so the audience sees the trace they already know disappear.

#### 8. Five instruments, five questions (optional)

| Instrument                        | Timed Poll question                                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `Metric.counter`                  | How many timed polls started, closed, delivered?                                                        |
| `Metric.gauge`                    | How many timers are waiting right now?                                                                  |
| `Metric.histogram`                | How long does delivery take, against the sink's timeout? (custom boundaries, as in `broadcastDuration`) |
| `Metric.frequency`                | Which outcomes do we see: `ok`, `retried`, `failed`?                                                    |
| `Metric.summary` / `Metric.timer` | Mention only.                                                                                           |

**Visual options:**

1. **Instrument panel.** Each instrument as a small dashboard widget, all live-animated from the same fake run: an odometer for the counter, a needle for the gauge, filling bars for the histogram, a tally for frequency. Each widget is captioned with its question.
2. **Plain table.** The table above, the instrument names in code font. Fine if time is short.

**Recommended:** 2 unless the slide survives the time cut; then 1.

#### 9. Write the invariant as metrics

- The Timed Poll's invariants: every poll that starts closes or fails (`started = closed + failed`), and every closed poll is delivered exactly once (`delivered = closed`).
- Code: counters defined in `Telemetry.ts` beside the existing ones, recorded in `run` with `Effect.tap` / `Effect.tapError` and `Metric.withAttributes({ outcome })`.
- When two counters that should balance stop balancing, you have a bug report without reading a single log.

**Visual options:**

1. **Flow (Sankey).** `started` flows into `closed` and then `delivered`. Two clicks break it: a leak drains out between `started` and `closed` (evicted timers), and an extra stream joins `delivered` (duplicate deliveries). Each imbalance is labelled with the bug it is. These are the two bugs Exercise 2 finds.
2. **Balance scale (3D).** `started` on one pan, `closed + failed` on the other. It sits level, then tips when a run vanishes. A second scale for `delivered` vs `closed` tips the other way.
3. **Code with live numbers.** The `run` code with each `Metric.update` call annotated by a counter that ticks as a simulated run steps through it. The imbalance shows up as numbers that stop matching.

**Recommended:** 1. It previews both Exercise 2 bugs in one picture.

#### 10. Labels are dimensions, ids are attributes

- `pollId` goes on spans as an attribute; metric labels are small closed sets such as `outcome` or `role`.
- Each label value is a new time series; a label with unbounded values (ids, emails, URLs) is a new series per value.
- From the app: the `isolate` label in `Telemetry.record`. A Workers isolate keeps counters in memory, restarts them from zero and exports them without a start time, so each isolate needs its own series or a backend can't tell a restart from a counter that didn't move. It's the one high-ish cardinality label we accept, and the comment says why.

**Visual options:**

1. **Series multiplying.** A small chart with one line. Add `outcome`: it splits into three. Add `pollId`: lines keep splitting with every poll until the chart is solid colour.
2. **Label cube (3D).** Each label is an axis of a cube of series: `outcome` × `role` × `isolate`, a few cells each. Adding `pollId` stretches one axis off into the distance.

**Recommended:** 1 for clarity; 2 if the deck already has a 3D moment on slide 5 and you want a second.

#### 11. The agent's loop: metric, trace, log

- The metric shows the imbalance (PromQL through `gcx`, against the local Grafana stack).
- TraceQL finds runs on the wrong side of it.
- The logs carry the payload.
- Show the real commands from `docs/agents/telemetry.md`. The same three steps work in production, and on a hosted backend for anyone without a container runtime; only the tool changes (that platform's query UI or CLI instead of `gcx`).

**Visual options:**

1. **Drill-down zoom (3D).** Three layers at increasing depth: a metric chart, a trace, a log line. The camera dollies forward through each one: click the spike, fall into the trace; click the red span, fall into its log line.
2. **Three terminal panes.** The real `gcx` command and its real output in three panes, revealed one per click. The most honest option; it shows exactly what the agent does in Exercise 2.
3. **Both.** The zoom as the transition, landing on the terminal panes.

**Recommended:** 2 for authenticity, upgraded to 3 if there's time.

### 12. Exercise 2: kickoff, instructions and discussion

Same format as Exercise 1: a kickoff title slide, an instructions slide with commands, files and what "done" means for each step, and a discussion slide whose teaser is the cliffhanger into the break. Drafted in `apps/slides/pages/telemetry/12-exercise-2.md`.

## Exercise 2: how the lecture feeds it

Starter branch `exercise/2-telemetry` on top of `exercise/1-timed-poll-solution`, and a reference solution for step 1 on `exercise/2-telemetry-solution` (the instructions slide points to it). Both are built; [branches.md](../branches.md) lists what each contains and passes. Slides are named by title below, since their numbers move.

Prerequisite: telemetry somewhere the agent can query it. That's the local Grafana stack, which `pnpm dev` starts when a container runtime is available (`docker` on `PATH`, or `DOCKER_BIN`), or a hosted OTLP backend set with `OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_EXPORTER_OTLP_HEADERS`. The setup slide asks for this at the start of the day, so nobody discovers it here. The instructions slide gives the `gcx` queries for the local stack; attendees on a hosted backend run the same queries in its own tools.

### The rules the metrics check

The lecture no longer has a slide for them, so the instructions slide states them:

- Every Timed Poll that starts either closes or fails: `started = closed + failed`.
- Every closed Poll is delivered exactly once: `delivered = closed`.

### Names

Settled here, so the slides and the code agree. Server span names come from the domain `Api`'s route templates (`HttpTracing.ts`), so every route below is declared in the `Api`.

| What                               | Name                                                                              |
| ---------------------------------- | --------------------------------------------------------------------------------- |
| Facilitator endpoint               | `POST /api/facilitator/polls/:pollId/timer`, payload `{ seconds }`                |
| Run span                           | `PollTimer.run`, `root: true`, linked to the request                              |
| Counters                           | `workshop.timed_polls.started`, `.closed`, `.failed`                              |
| Delivery outcomes                  | `workshop.timed_polls.deliveries`, label `outcome`: `ok` \| `retried` \| `failed` |
| Delivery duration                  | `workshop.timed_polls.delivery.duration` (histogram, ms)                          |
| Receiver count                     | `workshop.webhook.received`                                                       |
| Dev routes                         | `POST /api/dev/webhook`, `POST /api/dev/evict`                                    |
| In Prometheus (what `gcx` queries) | `workshop_timed_polls_closed_total`, `workshop_webhook_received_total`, …         |

`pollId` goes on spans as `workshop.poll.id`, never on a metric label ("Beware cardinality").

### The starter adds

- The Facilitator endpoint above. The Durable Object runs `PollTimer.run` with `state.waitUntil`, the same way `LiveUpdates` schedules its flushes. The run is **not** a root yet: it hangs off the ~10 ms request that started it (measured at 9 to 24 ms under `pnpm dev`). Fixing that is step 1.
- `ResultsSink.layerWebHook`, built on `HttpClient` with a request timeout, posting to `RESULTS_WEBHOOK_URL`. This is the design from Exercise 1's bonus, built. A comment says it keeps trace propagation on because the dev receiver is ours, and that a sink for a service we don't own (Slack) would turn it off with `Tracer.DisablePropagation` ("Parent or link?").
- Two dev-only routes, declared in the `Api` and served only under `alchemy dev` (the same `ALCHEMY_DEV` gate as the stand-in Facilitator):
  - `POST /api/dev/webhook`, the flaky receiver. It stores the delivery as a log line (`Webhook stored Poll N …`), counts it in `workshop.webhook.received`, and is slow on a cold start: 1.5 s when no delivery arrived in the last 5 s, against the sink's 1 s timeout. Exercise 1's retry (exponential from 1 s, 3 times) comes back 2 s later to a warm receiver, so each run stores its results twice and closes with outcome `retried`. `RESULTS_WEBHOOK_URL` points here in dev.
  - `POST /api/dev/evict`, which calls `state.abort()` on the Durable Object. The abort makes the RPC call itself fail, so the route catches that and answers `202`.
- `pnpm timed-poll`, a script in the style of `pnpm seed`: it starts a Timed Poll through the Facilitator endpoint (`--seconds`, default 10, so the telemetry arrives quickly) on a Poll of its own, in a Presentation it creates the first time. With `--evict` it calls `/api/dev/evict` halfway through the wait, and with `--new-poll` it adds a fresh Poll instead of reusing the first. Then it waits for the Poll to close and prints its status. Nobody has to hand-write a curl with Facilitator auth.

### Participants, in order

1. **Instrument, in the fast loop** ("Background work gets its own root", "Five instruments, five questions", "Summary: quantiles over time", "Beware cardinality").
   - Make the run its own trace: `root: true` and a link back to the request. Small, and it's the lecture's main tracing technique applied once.
   - Add the counters, the outcome counter and the duration histogram above to `PollTimer`, and assert them in the in-process tests with `Metric.value`: metrics can be tested without a backend.
2. **Diagnose, in the agent loop** ("Carrying a trace across the network", "The agent's loop", "The same loop, in gcx"). Run `pnpm timed-poll` a few times under `pnpm dev` and have the agent query the telemetry (with `gcx` on the local stack) to find `workshop_webhook_received_total > workshop_timed_polls_closed_total`, then the trace that explains it. Because the `traceparent` header crosses the hop, the receiver's spans sit inside each delivery attempt: a timed-out `deliver` with a stored delivery under it, then the retry with a second one. The tests still pass.
3. **The cliffhanger** ("What a trace can't show you"). `pnpm timed-poll --evict`. `started > closed + failed`; the Poll stays active on the Dashboard forever; and the trace has the Worker's request with only `Auth.facilitator` under it. Durability is the fix, which hands over to `@effect/workflow` after the break. If time is short, the facilitator runs this one live instead of the participants: it's one command, and its job is to end on the cliffhanger.

Each piece of this was checked in a throwaway spike on `exercise/1-timed-poll-solution` under `pnpm dev`; see [Decisions](#decisions).

## Building the visuals

The deck's diagrams are hand-built Vue components in `apps/slides/components/`: inline SVG driven by a `step` prop bound to `$clicks`, with a static layout for print and export (see `LayerSwapPlugs.vue`). The 2D options above follow that pattern, and several can reuse existing pieces: `TraceWaterfall` (slides 2, 7), `SequenceDiagram` (slide 5, option 2) and the `SourceTrace` layout (slide 2, option 2).

The deck has no 3D yet. Two ways to add it:

- **CSS 3D transforms** (`perspective`, `rotateX`, `translateZ`) on the same SVG and HTML pieces. No new dependencies, exports to PDF as a still frame, and enough for the isometric map, stacked planes and dolly zoom.
- **TresJS (three.js for Vue).** Real lighting and particles for the constellation and the travelling packet, at the cost of a new dependency, a heavier slide and a blank frame in PDF export unless each scene gets a static fallback.

Recommendation: CSS 3D for slide 5 and at most one other slide, so 3D marks the moments that matter rather than decorating every slide.

## Decisions

Settled on 2026-12-04 with a throwaway spike: the Exercise 1 solution under `pnpm dev`, a stand-in timer in the Durable Object, and a local OTLP capture server that recorded when each span, log and counter value arrived.

### The timer runs under `state.waitUntil`

| How the timer was started        | Its spans and logs                                                                                                 | Its counters                       |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------- |
| `Effect.forkDetach`              | Only those that ended before the RPC call returned. The rest are dropped silently, even though the timer finishes. | Exported by later events           |
| `state.waitUntil`                | All of them, in one batch when the timer ends                                                                      | Exported by later events           |
| `state.waitUntil`, then an abort | None from the Durable Object for that call. The Worker's request span still arrives.                               | Exported, and `started > finished` |

- Why: Alchemy builds the exporters for each event and flushes them when the event's scope closes. `state.waitUntil` holds that scope open until the work settles; a bare fork doesn't, so its telemetry has nowhere to go.
- Consequences: the Exercise 2 starter wires the timer with `state.waitUntil`, and exercises use short durations so the telemetry arrives quickly. The forked-fiber behaviour becomes a point on slide 4, and slide 7 now says the whole Durable Object side of an evicted run is lost.
- Settles the Timed Poll's open question "who runs the timer" ([timed-poll.md](../timed-poll.md)).

### Eviction trigger: `state.abort()` behind a dev-only route

- `state.abort(reason)` resets the Durable Object and ends everything in flight. Alchemy exposes it on `DurableObjectState`, and it works under `pnpm dev`.
- It kills every timer running in the object, not just one, and the RPC call that triggers it fails with an `RpcCallError`, which the route catches.
- In dev the counters survive the abort, because the Worker and the Durable Object share one isolate and one metrics registry there. Deployed, they are separate isolates, so a `started` increment the Durable Object hasn't flushed yet is lost with the isolate. Worth a speaker note, not a change to the exercise.
- Not tested: whether saving a server file during a run (which reloads the Worker) evicts it the same way. If it does, participants may hit the cliffhanger by accident.

### Flaky receiver: a dev-only route on the same Worker

- A route on the Worker is a real HTTP hop, with no extra process to start and no exporter of its own to configure.
- Checked: the delivery's `HttpClient` call sent `traceparent` without any extra code, and the receiver's server span and handler span landed in the timer's trace under each attempt. As built: `PollTimer.run → ResultsSink.deliver → POST → POST /api/dev/webhook → DevWebhook.receive`. With the receiver answering after 1.5 seconds against a 1-second timeout and one retry, it stored the results twice while the sender saw two timeouts.
- The production sink (Slack and the like) would turn propagation off with `Tracer.DisablePropagation` (slide 6); the dev receiver is ours, so it keeps it.
- Production: with `RESULTS_WEBHOOK_URL` unset, the Timed Poll logs its results with `layerLogger`. In dev it defaults to `http://localhost:1337/api/dev/webhook`, which is wrong if `alchemy dev` falls back to another port; set it in `apps/workshop/.env` then.

### Telemetry backend: the Grafana stack only

- **One local path:** the Grafana stack (`grafana/otel-lgtm`) that `pnpm dev` starts. Every attendee and every agent uses the same tools (`gcx`, PromQL, TraceQL), so slide 11 and Exercise 2's queries have one version.
- **Requirement:** a container runtime with `docker` on `PATH`, or `DOCKER_BIN=podman`. A shell alias doesn't work: Alchemy's Docker provider starts the CLI directly, without a shell. The setup slide lists it as a checklist item.
- **No container runtime:** set `OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_EXPORTER_OTLP_HEADERS` to a hosted OTLP backend (Grafana Cloud, Honeycomb and others in the README) and use that platform's tools.
- **Dropped:** motel, and the "motel plus a Prometheus binary" path for people without Docker. Two query workflows split the instructions for agents and humans. A spike did show Prometheus 3.12 accepting our metrics export unchanged, but one stack is worth more than a Docker-free option.
- The code and doc changes are in the "Telemetry: Grafana LGTM only" pull request (branch `telemetry/lgtm-only`).

### Still open

- [x] **Pick one option per slide.** Picked on 2026-12-04 and built in `apps/slides/pages/telemetry/` (see "As built" below).
- [x] **Reading metrics in tests.** `Telemetry.record` and `Telemetry.count` add a private `isolate` attribute, and `Metric.value` reads only the series with exactly the attributes it's given, so a test calling `Metric.value(counter)` reads an empty series. Settled: `Telemetry.value(metric, labels)` reads with the same attributes, and `PollTimer.test.ts` gives each test a fresh `MetricRegistry`.
- [x] **Staleness in the handout's PromQL.** Plain instant sums drop an isolate's series after Prometheus's 5-minute staleness window; the Grafana dashboard wraps them in `last_over_time(...[30m])`. Confirmed on a live stack: after a Worker reload, the plain sum showed 6 webhooks received against 8 stored. The handout's sums now use `last_over_time(...[30m])`.
- [x] **Metric names.** Settled in [Names](#names); slide 41 uses them.

### As built

The author's picks after reviewing every option. The sections above keep the original options for reference; where they disagree, this list and the deck win.

- **2** is two slides. "Adding spans with Effect.fn and withSpan": code to trace, with a real `withSpan` from `Auth.ts`. "Choosing what gets a span": the toggle goes from methods and helpers each traced (the granular view, which is good) to "everything" (SQL statements, metric ticks, decodes), and `fnUntraced` is how you choose. The framing is how to add tracing, not "trace less".
- **3**, "How a span finds its parent": the thread, broken by work handed through a `Queue` to a worker fiber forked by a layer, not by a nested `runPromise` (nobody writes that). The fix carries the span in the message and re-parents it with `Effect.withParentSpan`, as `LiveUpdates.record` captures `Effect.currentSpan`.
- **4**: the same thread, cut on purpose with `root: true` and a link; the notes explain what links are for.
- **5**, "Carrying a trace across the network": swimlanes with the split `traceparent`; the notes explain the flags, each hop and the SSE messages.
- **6**: the wall, then the same spans as separate traces joined by links (vote → flush → each browser).
- **7**: the ghost run at full width, with callouts on the trace and the counters in its header.
- **8**: the instrument panel, plus a new slide on `Metric.summary` (sliding-window quantiles; why this app keeps the histogram: quantiles from separate isolates can't be combined).
- **9** is cut. Slide 7's counters and slide 11's first step already show the imbalance; Exercise 2 still asks for the invariant counters.
- **10**, "Beware cardinality": series multiplying.
- **11**: the drill-down zoom, then the terminal panes as their own slide ("The same loop, in gcx").
