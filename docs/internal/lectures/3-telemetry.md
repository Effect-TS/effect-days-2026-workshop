# Lecture 3: Closing the runtime gap

This is the telemetry lecture for the [afternoon session](../../workshops/afternoon/README.md), running 15 minutes from 15:05 to 15:20, and it sets up Exercise 2. All slides for Lecture 3 and Exercise 2 are built in `apps/slides/slides.md` (slides 0 and 1) and `apps/slides/pages/telemetry/` (slides 2 through 12, plus the Break slide). Exercise 2 is built on `exercise/2-telemetry` and `exercise/2-telemetry-solution` (see [branches.md](../../workshops/afternoon/branches.md)).

**Thesis.** A trace explains _why_ one run went wrong. A metric shows _that_ something is wrong, including work that never finished. Effect gives you a good span hierarchy almost for free, as long as you name spans at the right boundaries, give background work its own root, and carry the trace across every network hop.

**What participants leave with.** Participants walk away with the four techniques that keep a trace tree readable without hand-written span plumbing, the recipe for carrying a trace across any channel, and the habit of turning a service's invariants into metrics an agent can check.

## Running order and time budget

| #   | Slide                                        | Part         | Time | File                                           | Visual                 |
| --- | -------------------------------------------- | ------------ | ---- | ---------------------------------------------- | ---------------------- |
| 0   | Closing the runtime gap (hero)               |              | 0:20 | `slides.md`                                    | no                     |
| 1   | The trace writes itself                      |              | 1:30 | `slides.md`                                    | `TraceWaterfall`       |
| 2a  | Adding spans with Effect.fn and withSpan     | A: hierarchy | 1:00 | `pages/telemetry/02-name-the-boundary.md`      | `BoundarySourceToSpan` |
| 2b  | Choosing what gets a span                    | A            | 1:00 | `pages/telemetry/02-name-the-boundary.md`      | `BoundaryNoiseToggle`  |
| 3   | How a span finds its parent                  | A            | 1:15 | `pages/telemetry/03-parent-in-the-fiber.md`    | `FiberParentLanes`     |
| 4   | Background work gets its own root            | A            | 1:15 | `pages/telemetry/04-background-own-root.md`    | `BackgroundRootThread` |
| 5   | Carrying a trace across the network          | A            | 2:00 | `pages/telemetry/05-crossing-the-network.md`   | `NetworkHopLanes`      |
| 6   | Parent or link?                              | A            | 0:45 | `pages/telemetry/06-parent-or-link.md`         | `ParentLinkWall`       |
| 7   | What a trace can't show you                  | B: metrics   | 1:15 | `pages/telemetry/07-what-a-trace-cant-show.md` | `GhostRunWaterfall`    |
| 8a  | Five instruments, five questions             | B            | 0:45 | `pages/telemetry/08-five-instruments.md`       | `InstrumentsPanel`     |
| 8b  | Summary: quantiles over time                 | B            | 0:45 | `pages/telemetry/08-five-instruments.md`       | `InstrumentsSummary`   |
| 10  | Beware cardinality                           | B            | 1:00 | `pages/telemetry/10-labels-vs-attributes.md`   | `CardinalitySeries`    |
| 11a | The agent's loop: metric, trace, log         | B            | 0:45 | `pages/telemetry/11-agent-loop.md`             | `AgentLoopZoom`        |
| 11b | The same loop, in gcx                        | B            | 1:00 | `pages/telemetry/11-agent-loop.md`             | `AgentLoopPanes`       |
| 12  | Exercise 2 kickoff, instructions, discussion |              | 0:30 | `pages/telemetry/12-exercise-2.md`             | no                     |

There is no slide 9: slide 7's counters and slide 11a's first step already show the metric imbalance, while Exercise 2's instructions slide states the two invariant rules directly.

That totals about 15 minutes 5 seconds. If you need to trim, cut in this order: fold "Parent or link?" into the speaker notes for "Carrying a trace across the network", condense "Summary: quantiles over time" to the single point that Workers isolates can't merge summary quantiles, and trim "The trace writes itself" down to the root span and the retry.

## Slides

### 0. Closing the runtime gap (hero)

Hero slide in `apps/slides/slides.md`. Static checks and fast tests caught a lot in Exercise 1, but they miss anything that only happens at runtime.

### 1. The trace writes itself

Built in `apps/slides/slides.md` with `TraceWaterfall`. Steps through one Timed Poll run across five clicks. One `Effect.fn` name and one attribute produce the whole tree, and `WorkshopRoom`'s spans nest under it for free. From there, `Effect.sleep` leaves a visible gap, the failed delivery turns red with its error tag, and the retry appears as its own span. Tell the room to remember the gap and the retry, because both return in Part B and Block 2.

### Part A: a good hierarchy by default

#### 2a. Adding spans with Effect.fn and withSpan

- Two APIs create spans: `Effect.fn("Service.method")` for functions, and `Effect.withSpan` for any effect value or pipeline step.
- Service calls nest automatically under their caller. `Effect.fnUntraced` keeps the generator syntax without creating a span, rolling helper time and `annotateCurrentSpan` calls up to the caller.
- `Effect.fn` also records its call site. In this version of Effect, that call site doesn't go on the span as an attribute. It goes into the error's stack, and the OTLP exporter writes that stack to `exception.stacktrace` on a failed span, so a failure points straight to the line that called it.
- Tie this back to Lecture 1: "every service method is an `Effect.fn`" is a convention a lint rule can enforce, so the agent never has to remember it.

**Built slide.** First slide in `apps/slides/pages/telemetry/02-name-the-boundary.md` with `BoundarySourceToSpan`. Shows code on the left (`PollTimer.ts`, `WorkshopRoom.ts`, and a real `Effect.withSpan` from `Auth.ts`) beside the spans they produce.

#### 2b. Choosing what gets a span

- `Effect.fnUntraced` is a granularity dial, not a rule to trace as little as possible. More detail helps until the steps a reader would name drown in noise.
- Where this app draws the line: service methods use `Effect.fn`, while repositories and internal helpers use `Effect.fnUntraced`.
- SQL statements still get their own `sqlite` spans from the SQL client nested under whichever method ran them. `Effect.fnUntraced` hides the helper, not its SQL.

**Built slide.** Second slide in `apps/slides/pages/telemetry/02-name-the-boundary.md` with `BoundaryNoiseToggle`. Toggles one Timed Poll run from 6 spans (minimal, service methods traced), to 33 spans (detailed, helpers promoted to `Effect.fn`), to 67 spans (everything, including SQL statements, metric counts, and row decodes).

#### 3. How a span finds its parent

- You never pass a span as a function argument. The current span lives in the fiber's `Context` under `Tracer.ParentSpan`, and every forked fiber copies that context.
- Because you resolve dependencies in the layer constructor (from Lecture 2), spans nest by _call_ rather than by where a service was built.
- Moving delivery to a `Queue` worker fiber forked at layer build time with `Effect.forkScoped` breaks that chain. The `Queue` carries the value, not the fiber's context, so the worker runs with no span in its context and every `ResultsSink.deliver` starts a new root trace with nothing tying it to `PollTimer.run`. No type checker or lint rule catches that.
- Fix it by reading `Effect.currentSpan` when offering onto the `Queue`, carrying the span on the job, and wrapping `deliver` in `Effect.withParentSpan`. `LiveUpdates` uses the same capture pattern with `Effect.option(Effect.currentSpan)`.

**Built slide.** `apps/slides/pages/telemetry/03-parent-in-the-fiber.md` with `FiberParentLanes`. Draws the current span as a coloured thread following calls and forks, shows it breaking at the `Queue` boundary into a disconnected trace, and reconnects it with `Effect.withParentSpan`.

#### 4. Background work gets its own root

- A Timed Poll started with `state.waitUntil` inherits the HTTP request's span, leaving a long background job hanging off a short request that finished right away.
- `Effect.withSpan(name, { root: true, links })` starts a new trace and links back to the span that caused it. `LiveUpdates.flush` is the real example here, linking to each change in its batch, and `Telemetry.detached` clears inherited span annotations, links, log annotations, and the actor.
- Rule of thumb: use a parent when the caller waits, and start a new root with a link when the job outlives its caller.
- You also have to hand background work to the runtime with `state.waitUntil`. Under `pnpm dev`, a timer started with a bare `Effect.forkDetach` ran to the end while the runtime silently dropped every span and log produced after the RPC call returned, because that call's exporters had already flushed and closed. `state.waitUntil` holds the call's scope and exporters open until the timer settles, delivering everything in one batch when the timer ends.

**Built slide.** `apps/slides/pages/telemetry/04-background-own-root.md` with `BackgroundRootThread`. Reuses slide 3's thread visual, cutting the thread on purpose with `root: true` and tying a link back to the starting request.

#### 5. Carrying a trace across the network

Every hop follows the same recipe: serialize the current span as a W3C `traceparent`, carry it in whatever the channel supports, rebuild it on the other side as an `ExternalSpan`, and continue from there. The app crosses three hops, each with a different carrier:

| Hop                                  | Carrier                | Who does it                                                                                                                                                                                                                                                   |
| ------------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser to Worker (HTTP)             | a header               | Effect handles it. `HttpClient` writes the header and the server middleware reads it. `apps/workshop/src/server/HttpTracing.ts` names both sides `METHOD /route/:template` and skips tracing `/api/otlp`, so exporting telemetry doesn't make more telemetry. |
| Worker to Durable Object (RPC)       | a trailing argument    | Alchemy handles it. Native RPC has no headers, so the stub appends `~alchemy/traceparent` and the DO strips it off (`RpcTraceContext.ts` in `.repos/alchemy-effect/packages/cloudflare/src/Workers/internal/`).                                               |
| Durable Object to browser (SSE push) | a field in the message | We handle it. The live message schema (`packages/domain/src/Live.ts`) includes a `traceparent` field. `Telemetry.currentTraceparent` writes it and `apps/workshop/src/web/services/LiveStream.ts` reads it.                                                   |

If a channel can carry a string, it can carry a trace. Use a browser opening live results (`GET /api/live/polls/7`) as the example rather than a vote, because `LiveUpdates.subscribe` writes the first SSE message inside that request so all three hops share one trace id. On push updates after a vote, `LiveUpdates.flush` starts a new root and `web.LiveStream.received` starts its own root with a link back, setting up slide 6.

**Built slide.** `apps/slides/pages/telemetry/05-crossing-the-network.md` with `NetworkHopLanes`. Uses three swimlanes with the split `traceparent` (`00`, trace id, span id, flags) carried across HTTP, RPC, and SSE.

#### 6. Parent or link?

- Use a parent for request/response hops where the caller waits, like HTTP and RPC.
- Use a link for push and fan-out. One vote notifies every open browser, so `web.LiveStream.received` starts its own root and links back to the sender through `senderLinks` in `LiveStream.ts`. That sender is `LiveUpdates.flush`, itself a root linked to the votes in its batch, so a browser's span reaches the vote across two links instead of growing one trace with 200 children.
- Turn propagation off for calls to services you don't own, such as Slack: `Tracer.DisablePropagation` drops both the client span and the header, while setting `HttpClient.TracerPropagationEnabled` to `false` keeps the span and drops only the header.

**Built slide.** `apps/slides/pages/telemetry/06-parent-or-link.md` with `ParentLinkWall`. Shows a wall of 200 child spans under one vote, then breaks them into separate linked traces (`vote → flush → each browser`).

### Part B: metrics

#### 7. What a trace can't show you

- Effect queues a span for export only when it _ends_. `OtlpTracer` pushes each span inside `end()`, and Alchemy creates exporters per event with a one-hour interval, flushing them when the event's scope closes. Open spans never leave the process.
- Because the timer runs under `state.waitUntil`, the starting call holds its exporters open until the timer finishes. If the Durable Object is evicted mid-sleep, that call never flushes. Every span and log the Durable Object produced for that call disappears, including `activatePoll`.
- The Worker runs as a separate event, so its HTTP request span still arrives with only `Auth.facilitator` under it and nothing from the Durable Object. That looks identical to a call still running.
- Incrementing `workshop.timed_polls.started` before the sleep leaves a record that survives eviction. Seeing `started > closed + failed` gives a positive signal that a run disappeared.
- If someone asks, note that tools like Pydantic Logfire send a placeholder "pending span" on start, which isn't part of OTLP and isn't what this stack does.

**Built slide.** `apps/slides/pages/telemetry/07-what-a-trace-cant-show.md` with `GhostRunWaterfall`. Shows the ghost run waterfall at full width with callouts on the faded Durable Object spans and the `started`, `closed`, and `failed` counters in the header.

#### 8a. Five instruments, five questions

| Instrument         | Timed Poll question                                                                                        |
| ------------------ | ---------------------------------------------------------------------------------------------------------- |
| `Metric.counter`   | How many timed polls started, closed, or delivered?                                                        |
| `Metric.gauge`     | How many timers are waiting right now?                                                                     |
| `Metric.histogram` | How long does delivery take against the sink's timeout? Uses custom boundaries, as in `broadcastDuration`. |
| `Metric.frequency` | Which outcomes do we see: `ok`, `retried`, or `failed`?                                                    |

**Built slide.** First slide in `apps/slides/pages/telemetry/08-five-instruments.md` with `InstrumentsPanel`. Shows four live dashboard widgets driven by one simulated Timed Poll, then hands off to `Metric.summary` on the next slide.

#### 8b. Summary: quantiles over time

- `Metric.summary` keeps recent observations in a sliding window (`maxAge`, `maxSize`, `quantiles`) and computes exact quantiles on read. `count`, `min`, `max`, and `sum` stay lifetime totals.
- Explain why this app keeps histograms instead of summaries: histogram buckets are counts that Prometheus can sum across Workers isolates, whereas summary quantiles are computed per isolate and cannot be merged across isolates. Summaries fit a single long-running process or in-process tests.
- Mention `Metric.timer` in the notes: it is a histogram over `Duration` in milliseconds, not a summary.

**Built slide.** Second slide in `apps/slides/pages/telemetry/08-five-instruments.md` with `InstrumentsSummary`. Animates p50 and p99 reacting to slow deliveries and aging out, beside a `Metric.summary` snippet for `workshop.timed_polls.delivery.duration`.

#### 10. Beware cardinality

- Put `pollId` on spans as `workshop.poll.id`, and keep metric labels to small closed sets like `outcome` or `role`.
- Each distinct label combination creates a new time series. Unbounded values like ids, emails, or URLs explode cardinality.
- Point to `isolate` in `Telemetry.record` as the one deliberate exception: Workers isolates keep counters in memory, restart from zero, and export without a start time, so each isolate needs its own series for a backend to tell a restart from an idle counter.

**Built slide.** `apps/slides/pages/telemetry/10-labels-vs-attributes.md` with `CardinalitySeries`. Splits one counter line into three for `outcome`, explodes it when adding `pollId`, moves `pollId` to the span, and calls out `isolate`.

#### 11a. The agent's loop: metric, trace, log

- First, PromQL spots the imbalance (`workshop_webhook_received_total` above `workshop_timed_polls_closed_total`) without reading a single log.
- Next, TraceQL finds runs where a failed `ResultsSink.deliver` still reached `POST /api/dev/webhook`.
- Finally, LogQL reads the stored payloads for that `trace_id` and proves the same Poll results were stored twice.

**Built slide.** First slide in `apps/slides/pages/telemetry/11-agent-loop.md` with `AgentLoopZoom`. Steps through the three signals, zooming from the counter gap into the trace and then into the duplicate log lines.

#### 11b. The same loop, in gcx

- Shows the real `gcx` commands from `docs/agents/telemetry.md` and `docs/workshops/afternoon/exercises/2-telemetry.md` against the local Grafana stack: PromQL with `last_over_time(...[30m])`, TraceQL, and LogQL.
- The same three steps work in production and on hosted OTLP backends, swapping only the query tool.

**Built slide.** Second slide in `apps/slides/pages/telemetry/11-agent-loop.md` with `AgentLoopPanes`. Reveals the three terminal panes one per click.

### 12. Exercise 2: kickoff, instructions, discussion, and break

Uses the same format as Exercise 1: a kickoff hero, an instructions slide pointing to [docs/workshops/afternoon/exercises/2-telemetry.md](../../workshops/afternoon/exercises/2-telemetry.md), a discussion slide whose teaser sets up Block 2, and the 30-minute Break slide. Built in `apps/slides/pages/telemetry/12-exercise-2.md`.

## Exercise 2: how the lecture feeds it

The starter branch `exercise/2-telemetry` sits on top of `exercise/1-timed-poll-solution`, and `exercise/2-telemetry-solution` holds a reference solution for step 1 that the instructions slide points to. Both branches are built, and [branches.md](../../workshops/afternoon/branches.md) lists what each contains and passes. The notes below name slides by title because their numbers move.

Participants need telemetry somewhere the agent can query it. That means either the local Grafana stack, which `pnpm dev` starts when a container runtime is available (`docker` on `PATH` or `DOCKER_BIN`), or a hosted OTLP backend configured with `OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_EXPORTER_OTLP_HEADERS`. The setup slide asks for this at the start of the day so nobody discovers it here. The handout gives the `gcx` queries for the local stack, and attendees on a hosted backend run the same queries in its own tools.

### The rules the metrics check

Because the lecture no longer has a dedicated slide for them, the instructions slide states them:

- Every Timed Poll that starts either closes or fails (`started = closed + failed`).
- Every closed Poll is delivered exactly once (`delivered = closed`).

### Names

These names keep the slides and the code in agreement. Because `apps/workshop/src/server/HttpTracing.ts` builds server span names from the domain `Api`'s route templates, the `Api` declares every route below.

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

Put `pollId` on spans as `workshop.poll.id`, never on a metric label ("Beware cardinality").

### The starter adds

- The Facilitator endpoint above. The Durable Object runs `PollTimer.run` with `state.waitUntil`, the same way `LiveUpdates` schedules its flushes. The run is **not** a root yet. It hangs off the short request that started it, which we measured at 9 to 24 ms under `pnpm dev`. Fixing that is step 1.
- `ResultsSink.layerWebHook`, built on `HttpClient` with a 1-second request timeout and posting to `RESULTS_WEBHOOK_URL`. This builds out the design from Exercise 1's bonus. A comment explains that it leaves trace propagation on because the dev receiver is ours, whereas a sink for a third-party service like Slack would turn it off with `Tracer.DisablePropagation` or `HttpClient.TracerPropagationEnabled` ("Parent or link?").
- Two dev-only routes declared in the `Api` and served only under `alchemy dev`, behind the same `ALCHEMY_DEV` gate as the stand-in Facilitator:
  - `POST /api/dev/webhook` is the flaky receiver (`apps/workshop/src/server/DevWebhook.ts`). It stores each delivery as a log line (`Webhook stored Poll N …`) and counts it in `workshop.webhook.received`. On a cold start, when no delivery arrived in the last 5 seconds, it takes 1.5 seconds to answer against the sink's 1-second timeout. Exercise 1's retry (exponential from 1 second, 3 times) arrives at a warm receiver that answers immediately, so each run stores its results twice and closes with outcome `retried`. In dev, `RESULTS_WEBHOOK_URL` points here.
  - `POST /api/dev/evict` calls `state.abort()` on the Durable Object. Because the abort makes the RPC call itself fail, the route catches that error and answers `202`.
- `pnpm timed-poll`, a script in the style of `pnpm seed`. It creates a Presentation on its first run, then starts a Timed Poll through the Facilitator endpoint on a Poll of its own, defaulting to `--seconds` 10 so telemetry arrives quickly. With `--evict` it calls `/api/dev/evict` halfway through the wait, and with `--new-poll` it adds a fresh Poll instead of reusing the first. It then waits for the Poll to close and prints its status, so nobody has to hand-write a curl with Facilitator auth.

### Participants, in order

1. **Instrument, in the fast loop** ("Background work gets its own root", "Five instruments, five questions", "Summary: quantiles over time", "Beware cardinality").
   - Make the run its own trace with `root: true` and a link back to the request. It is a small change that applies the lecture's main tracing technique once.
   - Add the counters, the outcome counter, and the duration histogram above to `PollTimer`, then assert them in the in-process tests with `Telemetry.value(metric, labels)`. That shows you can test metrics without a backend.
2. **Diagnose, in the agent loop** ("Carrying a trace across the network", "The agent's loop: metric, trace, log", "The same loop, in gcx"). Run `pnpm timed-poll` a few times under `pnpm dev`, then have the agent query the telemetry with `gcx` on the local stack. It finds `workshop_webhook_received_total > workshop_timed_polls_closed_total` and pulls up the trace that explains it. Because the `traceparent` header crosses the hop, the receiver's spans sit inside each delivery attempt: a timed-out `deliver` with a stored delivery under it, then the retry with a second one. The tests still pass.
3. **The cliffhanger** ("What a trace can't show you"). Run `pnpm timed-poll --evict`. Now `started > closed + failed`, the Poll stays active on the Dashboard forever, and the trace only shows the Worker's request with `Auth.facilitator` under it. Durability is the fix, handing over to `@effect/workflow` after the break. If time is short, the facilitator runs this one live instead of the participants. It takes one command, and its job is to end on the cliffhanger.

We checked each piece in a throwaway spike on `exercise/1-timed-poll-solution` under `pnpm dev` (see [Decisions](#decisions)).

## Decisions

We settled these choices on 2026-12-04 with a throwaway spike running the Exercise 1 solution under `pnpm dev`, a stand-in timer in the Durable Object, and a local OTLP capture server that recorded when each span, log, and counter value arrived.

### The timer runs under `state.waitUntil`

| How the timer was started        | Its spans and logs                                                                                                       | Its counters                              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| `Effect.forkDetach`              | Only those that ended before the RPC call returned. The runtime silently drops the rest, even though the timer finishes. | Exported by later events                  |
| `state.waitUntil`                | All of them, in one batch when the timer ends                                                                            | Exported by later events                  |
| `state.waitUntil`, then an abort | None from the Durable Object for that call. The Worker's request span still arrives.                                     | Exported, and `started > closed + failed` |

- Alchemy builds the exporters for each event and flushes them when the event's scope closes. `state.waitUntil` holds that scope open until the work settles, whereas a bare fork lets it close and leaves the telemetry with nowhere to go.
- As a result, the Exercise 2 starter wires the timer with `state.waitUntil`, and the exercises use short durations so the telemetry arrives quickly. The forked-fiber behaviour became a point on slide 4, and slide 7 states that the whole Durable Object side of an evicted run is lost.
- This settled the Timed Poll's open question on who runs the timer in [timed-poll.md](../timed-poll.md).

### Eviction trigger: `state.abort()` behind a dev-only route

- `state.abort(reason)` resets the Durable Object and ends everything in flight. Alchemy exposes it on `DurableObjectState`, and it works under `pnpm dev`.
- It kills every timer running in the object, not just one. The RPC call that triggers it fails with an `RpcCallError`, which the route catches.
- In dev, the counters survive the abort because the Worker and the Durable Object share one isolate and one metrics registry. Deployed, they run in separate isolates, so a `started` increment the Durable Object hasn't flushed yet disappears with the isolate. That is worth a speaker note, not a change to the exercise.
- **Untested:** we have not tested whether saving a server file during a run, which reloads the Worker, evicts timers the same way. If it does, participants may hit the cliffhanger by accident.

### Flaky receiver: a dev-only route on the same Worker

- A route on the Worker gives us a real HTTP hop, with no extra process to start and no exporter of its own to configure.
- The spike confirmed that the delivery's `HttpClient` call sends `traceparent` without extra code, and that the receiver's server span and handler span land in the timer's trace under each attempt. As built, the span chain is `PollTimer.run → ResultsSink.deliver → POST → POST /api/dev/webhook → DevWebhook.receive`.
- As built in `apps/workshop/src/server/DevWebhook.ts`, the receiver simulates a cold start: after 5 seconds without a delivery, it sleeps 1.5 seconds before answering against the sink's 1-second timeout. The first attempt times out after storing, and the retry hits a warm receiver that answers right away, storing a second time and closing the run with outcome `retried`. In the earlier spike, where the stand-in receiver stayed slow on every call, it stored the results twice while the sender saw two timeouts.
- A production sink calling a third-party service would turn propagation off with `Tracer.DisablePropagation` or `HttpClient.TracerPropagationEnabled` (slide 6). Because the dev receiver belongs to this app, we keep propagation on.
- In production, when `RESULTS_WEBHOOK_URL` is unset, the Timed Poll logs its results with `layerLogger`. In dev it defaults to `http://localhost:1337/api/dev/webhook`, which is wrong if `alchemy dev` falls back to another port. If that happens, set it in `apps/workshop/.env`.

### Telemetry backend: the Grafana stack only

- **One local path.** Everyone running locally uses the Grafana stack (`grafana/otel-lgtm`) that `pnpm dev` starts. Every attendee and every agent uses the same tools (`gcx`, PromQL, TraceQL), so "The same loop, in gcx" and Exercise 2's queries have one version.
- **Container runtime requirement.** Participants need a container runtime with `docker` on `PATH`, or `DOCKER_BIN=podman`. A shell alias doesn't work because Alchemy's Docker provider starts the CLI directly, without a shell. The setup slide lists this as a checklist item.
- **No container runtime.** Set `OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_EXPORTER_OTLP_HEADERS` to a hosted OTLP backend (Grafana Cloud, Honeycomb, and others in [docs/development/telemetry.md](../../development/telemetry.md)) and use that platform's tools.
- **Dropped alternatives.** We dropped motel and the "motel plus a Prometheus binary" path for people without Docker. Two query workflows split the instructions for agents and humans. A spike did show Prometheus 3.12 accepting our metrics export unchanged, but one stack is worth more than a Docker-free option.

### Reading metrics in tests and PromQL staleness

- **Reading metrics in tests.** `Telemetry.record` and `Telemetry.count` add a private `isolate` attribute, and `Metric.value` matches attributes exactly, so a test calling bare `Metric.value(counter)` reads an empty series. We added `Telemetry.value(metric, labels)` to read with the same `isolate` attribute, and `PollTimer.test.ts` gives each test a fresh `MetricRegistry`.
- **Staleness in the handout's PromQL.** Plain instant sums drop an isolate's series after Prometheus's 5-minute staleness window, while the Grafana dashboard wraps them in `last_over_time(...[30m])`. Confirmed on a live stack where a Worker reload left a plain sum showing 6 webhooks received against 8 stored. The handout's sums use `last_over_time(...[30m])`.
- **Settled metric names.** The metric names in [Names](#names) match the built Exercise 2 code and appear on "The agent's loop: metric, trace, log", "The same loop, in gcx", and Exercise 2's "Discussion" slide.
