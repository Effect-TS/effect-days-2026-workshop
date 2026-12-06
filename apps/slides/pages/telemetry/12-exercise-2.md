```yaml
class: hero
```

<div class="eyebrow">Block 1 · Exercise 2</div>
<h1>Catch it at <span class="brand">runtime</span></h1>
<p class="welcome-sub">Instrument the Timed Poll, then let your agent read what it did</p>
<div class="welcome-meta">
  <span class="tag brand">Exercise</span>
</div>

<!--
- Three steps, in order.
  - Step 1: instrument `PollTimer` with a detached root span and five metrics, then assert those metrics in-process with no backend.
  - Step 2: run the app against telemetry and have your agent diagnose a duplicate webhook delivery.
  - Step 3: evict the Durable Object mid-wait to see a vanished run.
- Starter branch `exercise/2-telemetry` builds on Exercise 1's solution.
  - Adds `POST /api/facilitator/polls/:pollId/timer`, which schedules `PollTimer.run` with `state.waitUntil`.
  - Adds `ResultsSink.layerWebHook` (1 s timeout, trace propagation on), a flaky dev receiver (`POST /api/dev/webhook`), a dev evict route (`POST /api/dev/evict`), and the `pnpm timed-poll` script.
- Needs a telemetry backend your agent can query.
  - Default: local Grafana stack (`grafana/otel-lgtm` in container `workshop-telemetry`), started by `pnpm dev` when `docker` is on `PATH` or `DOCKER_BIN=podman` is set. Needs `gcx` (included in `nix develop`).
  - No container runtime: set `OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_EXPORTER_OTLP_HEADERS` in `apps/workshop/.env`. `pnpm dev` skips the container, and you use that backend's query UI or CLI instead of `gcx`.
- Timing: 20 minutes total, 15:20 to 15:40, plus 5 minutes from 15:40 to 15:45 for the cliffhanger before the break.
  - 10 minutes to build with your agent, 5 minutes to compare with neighbours, 5 minutes to discuss as a room.
  - Guide your agent instead of editing by hand. Point it at `docs/agents/telemetry.md` and `docs/workshops/afternoon/exercises/2-telemetry.md`.
  - If running late: run Step 3 live from the podium with `pnpm timed-poll --evict` instead of having the room run it.

→ Here's where to start.
-->

---

```yaml
class: code
```

<div class="eyebrow">Exercise 2</div>

# Instructions

<div class="ex-start">
<ol class="ex-steps">
  <li>
    <b>Instrument <code>PollTimer</code></b>
    <span class="mono">src/server/PollTimer.ts</span>
  </li>
  <li>
    <b>Find the duplicate delivery</b>
    <span class="mono">pnpm timed-poll, then ask your agent</span>
  </li>
  <li>
    <b>Evict it mid-wait</b>
    <span class="mono">pnpm timed-poll --evict</span>
  </li>
</ol>
<div class="ex-term">

```bash
git switch exercise/2-telemetry
pnpm dev
```

<div class="ex-given">
  <p>Everything else is in the handout:</p>
  <ul>
    <li><code>docs/workshops/afternoon/exercises/2-telemetry.md</code></li>
    <li>What's already there, the names to use, and what "done" means</li>
    <li>Sample <code>gcx</code> queries for each step</li>
  </ul>
  <div class="ex-timing">
    <div><b>10 min</b>build with your agent</div>
    <div><b>5 min</b>compare with your neighbours</div>
    <div><b>5 min</b>discuss as a room</div>
  </div>
</div>
</div>
</div>

<!--
- Start on `exercise/2-telemetry`, run `pnpm dev`, and trigger runs with `pnpm timed-poll`.
  - `pnpm dev` starts the app on `http://localhost:1337` and the local Grafana stack on `http://localhost:3000`.
  - `pnpm timed-poll` runs in a second terminal. It creates a Presentation named "Exercise 2: Timed Polls" on its first run, starts a 10 s Timed Poll via `POST /api/facilitator/polls/:pollId/timer`, waits for close, and prints the status and Dashboard link. No `pnpm seed` needed. Later runs reuse the same Poll unless you pass `--new-poll`.
  - Baseline on the starter branch: `pnpm check` passes and `pnpm --filter @workshop/app test PollTimer` reports `6 passed, 5 todo`.
  - Stack readiness checks (run from the repo root so `gcx` reads `.gcx.yaml`):
    - `docker ps --filter name=workshop-telemetry --format '{{.Status}}'`
    - `gcx config check --context lgtm-local`
    - `gcx datasources list` (prints JSON, not a table)
    - `curl -s http://localhost:1337/api/otlp/status` (expects `{"accepting":true}`)
- State the two rules the metrics check.
  - Every started Timed Poll closes or fails: `started = closed + failed`.
  - Every closed Poll delivers once: `delivered = closed`.
  - Any mismatch means something broke at runtime.
- Step 1: instrument `PollTimer` and verify metrics in-process.
  - The slide shortens Step 1 to `src/server/PollTimer.ts`. Full paths for all three files live under `apps/workshop/`: `apps/workshop/src/server/Telemetry.ts`, `apps/workshop/src/server/PollTimer.ts`, and `apps/workshop/test/PollTimer.test.ts`.
  - Reference solution on `exercise/2-telemetry-solution`, Step 1 only, inspect with `git diff exercise/2-telemetry exercise/2-telemetry-solution`:
    - Detached root span: follow `LiveUpdates.flush` and `LiveUpdates.record` in `apps/workshop/src/server/LiveUpdates.ts`. Change `run` from `Effect.fn("PollTimer.run")` to `Effect.fnUntraced` so it does not open a child span before capturing `Effect.option(Effect.currentSpan)`. Wrap an inner `steps` helper in `Effect.withSpan("PollTimer.run", { root: true, links, attributes: { [Telemetry.Attr.pollId]: input.pollId } })`, and pipe `Telemetry.detached` outside `withSpan` so inherited span annotations, links, log annotations, and `CurrentActor` do not leak onto the background run.
    - Metrics in `Telemetry.ts`, beside `broadcastDuration`: define `Metric.counter` with `incremental: true` for `workshop.timed_polls.started`, `workshop.timed_polls.closed`, `workshop.timed_polls.failed`, and `workshop.timed_polls.deliveries`. Define `Metric.histogram` for `workshop.timed_polls.delivery.duration` in ms with boundaries `[10, 25, 50, 100, 250, 500, 750, 1000, 1500, 2500]` around the 1 s timeout.
    - Recording in `PollTimer.ts`: call `Telemetry.count` and `Telemetry.record` so every series carries the `isolate` label via `Metric.withAttributes`, and keep `pollId` off every metric. Count `started` at the top of `steps` before `activatePoll` and sleep so evicted or failing runs still register, `closed` after `deliver` succeeds, and `failed` in `Effect.tapError` on `steps`. Measure every attempt, including failed ones, in an `attempt` helper with `Clock.currentTimeMillis` and `Effect.ensuring`. Track attempt count in a `Ref` inside a `deliver` helper and record one `deliveries` outcome per run outside `Effect.retry`: `Effect.tapError` counts `{ outcome: "failed" }`, and `Effect.tap` counts `{ outcome: "ok" }` on attempt 1 or `{ outcome: "retried" }` otherwise.
    - Tests in `PollTimer.test.ts`: fill in the five `it.todo` tests using `Telemetry.value(metric, labels)`. Each test gets a fresh `MetricRegistry`, forks a 60 s run, and calls `TestClock.adjust("10 minutes")` so retries finish. The five tests check: `started: 1, closed: 1, failed: 0` on success; `outcome: "ok"` on first try; `outcome: "retried"` with `failFirst: 2`; `duration.count === 3` with `failFirst: 2`; and `started: 1, closed: 0, failed: 1` plus `outcome: "failed"` with `failFirst: 100`.
  - Done looks like on screen: `pnpm check` passes, `pnpm --filter @workshop/app test PollTimer` reports `11 passed`, and after one `pnpm timed-poll` run `gcx traces query --since 15m -o table '{ name = "PollTimer.run" }'` shows `PollTimer.run` as the root `NAME` (not `POST /api/facilitator/polls/:pollId/timer`). Opening that `TRACE_ID` in Grafana Tempo (`http://localhost:3000/explore`) shows a clickable link back to the starting request.
- Step 2: run `pnpm timed-poll` a few times and have your agent find the duplicate delivery.
  - Point the agent at `docs/agents/telemetry.md` and `docs/workshops/afternoon/exercises/2-telemetry.md`, then ask why `workshop_webhook_received_total` is higher than `workshop_timed_polls_closed_total`.
  - Why it happens: `POST /api/dev/webhook` (`apps/workshop/src/server/DevWebhook.ts`) stores the payload as a log line, increments `workshop.webhook.received`, and sleeps 1.5 s when cold (no delivery in the last 5 s) against `ResultsSink.layerWebHook`'s 1 s timeout. The retry hits a warm receiver that answers immediately, so every run stores twice and finishes with `outcome="retried"`.
  - Done looks like across all three signals:
    - Metrics: `workshop_webhook_received_total > workshop_timed_polls_closed_total` (two received per closed run), `workshop_timed_polls_deliveries_total` shows `outcome="retried"`, and p95 `workshop_timed_polls_delivery_duration_bucket` is near or above 1000 ms.
    - Traces: `{ name = "ResultsSink.deliver" && status = error } >> { name = "POST /api/dev/webhook" }` returns a failed delivery with the receiver's span nested under it (because `traceparent` crossed the hop), followed by a retry that delivers again.
    - Logs: `{service_name="workshop"} | trace_id="<TRACE_ID>"` shows two `"Webhook stored Poll N ..."` lines for the same Poll, while `pnpm test` still passes.
- Step 3: evict the Durable Object mid-wait with `pnpm timed-poll --evict`.
  - Calls `POST /api/dev/evict` halfway through the wait, which runs `state.abort()` and kills the in-flight `state.waitUntil` work before exporters flush.
  - Done looks like: the Poll stays active on `http://localhost:1337/dashboard`, Prometheus shows `started > closed + failed`, and opening the Worker trace for `POST /api/facilitator/polls/:pollId/timer` with `gcx traces get` shows only `Auth.facilitator` under it, with no `TimedPolls.start` from the Durable Object.
  - Do not fix either bug here. Block 2 handles durability.
- Common ways people get stuck while you walk the room:
  - Duplicate `PollTimer.run` span hanging off the HTTP request: they kept `Effect.fn("PollTimer.run")` on `run` instead of switching it to `Effect.fnUntraced`, so `Effect.fn` opened a child span before `Effect.currentSpan` ran.
  - Retried run counts both `failed` and `retried` in `workshop.timed_polls.deliveries`: they put `Effect.tapError` inside `Effect.retry` instead of after it.
  - Metric test reads 0: they called bare `Metric.value` instead of `Telemetry.value(metric, labels)`. `Telemetry.count` and `Telemetry.record` add a private `isolate` label, and `Metric.value` requires an exact label match.
  - No traces or logs during the 10 s wait: `state.waitUntil` holds the call's exporters open and flushes in one batch when `PollTimer.run` ends. Wait for the run to finish before querying.
  - `gcx` cannot find `lgtm-local` or datasources: they ran `gcx` from `apps/workshop/` instead of the repo root where `.gcx.yaml` lives.
  - PromQL counts drop after a reload or miss the first run: sum across `isolate` with `last_over_time(...[30m])` (plain sums drop series 5 minutes after the last sample, and `increase()` misses the first increment because there is no zero sample).
  - Histogram `rate()` query returns empty after a single run: `rate()` needs at least two pushed samples per isolate. Run `pnpm timed-poll` again or query `last_over_time(workshop_timed_polls_delivery_duration_bucket[30m])`.
  - `alias docker=podman` fails: Alchemy runs the binary without a shell. Set `DOCKER_BIN=podman` in the shell or `apps/workshop/.env`.
  - `alchemy dev` bound a port other than 1337: default dev `RESULTS_WEBHOOK_URL` (`http://localhost:1337/api/dev/webhook`) will miss; set `RESULTS_WEBHOOK_URL` in `apps/workshop/.env`, and pass `WORKSHOP_URL` when running `pnpm timed-poll`.
- Watch the clock: 10 minutes build, 5 minutes compare with neighbours, 5 minutes room discussion.
  - If the room is behind at minute 10, skip participant Step 3 and run `pnpm timed-poll --evict` live from the podium before Discussion.

→ Call time after 15 minutes and move to Discussion.
-->

---

```yaml
class: code
clicks: 4
```

<div class="eyebrow">Exercise 2</div>

# Discussion

<div class="ex-discuss">
  <div class="panel">
    <div class="panel-head"><span>01</span> The trace</div>
    <p>What did a run's trace look like before <code>root: true</code>? What does the link let you do now?</p>
    <div v-click="1" class="ex-answer">
      <div>Was a bar past its parent. Now its own root, linked back.</div>
      <div class="ex-proof">PollTimer.run · root: true · links</div>
    </div>
  </div>
  <div class="panel">
    <div class="panel-head"><span>02</span> The labels</div>
    <p>Which labels did you put on the delivery metrics, and what went on the span instead?</p>
    <div v-click="2" class="ex-answer">
      <div><code>outcome</code> on the counter. The poll id only on the span.</div>
      <div class="ex-proof">workshop_timed_polls_deliveries_total · workshop.poll.id</div>
    </div>
  </div>
  <div class="panel">
    <div class="panel-head"><span>03</span> The duplicate</div>
    <p>Which signal showed it first? Why did every test still pass?</p>
    <div v-click="3" class="ex-answer">
      <div>Received went above closed. The test sink never half-delivers.</div>
      <div class="ex-proof">workshop_webhook_received_total</div>
    </div>
  </div>
  <div class="panel">
    <div class="panel-head"><span>04</span> The vanished run</div>
    <p>What told you a run was gone? What would the trace alone have shown?</p>
    <div v-click="4" class="ex-answer">
      <div>Started passed closed plus failed. Trace alone looks in flight.</div>
      <div class="ex-proof">workshop_timed_polls_started_total</div>
    </div>
  </div>
</div>

<p class="ex-teaser">The timer died with the Durable Object, and the retry delivered twice. What would it take for a multi-step service to survive both?</p>

<style>
.ex-discuss {
  gap: 14px;
}
.ex-discuss .panel {
  padding: 16px 22px;
}
.ex-discuss p {
  margin-top: 6px !important;
  font-size: 18px !important;
  line-height: 1.35 !important;
}
.ex-answer {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
  font-size: 17px;
  line-height: 1.35;
  color: var(--fg);
}
.ex-answer .ex-proof {
  margin-top: 4px;
  font-family: "JetBrains Mono", monospace;
  font-size: 15px;
  color: var(--muted);
}
.ex-teaser {
  margin-top: 16px !important;
  font-size: 18px !important;
}
</style>

<!--
- Last 5 minutes as a room, after 5 minutes in small groups. Get two or three answers per card before clicking.
  - If running late: spend 30 seconds each on cards 01 and 02, and protect time for cards 03, 04, and the teaser because Block 2 starts from them.
- [click] Card 01 reveals `PollTimer.run · root: true · links`: own root trace, linked back to the request.
  - Steering answer: before `root: true`, `PollTimer.run` hung off the ~10 ms `POST /api/facilitator/polls/:pollId/timer` request, measured at 9 to 24 ms in dev, so the child bar stretched over 10 seconds past its finished parent. With `root: true` and `links` plus `Telemetry.detached`, the run gets its own root trace and Grafana Tempo shows a clickable link back to the request that started it.
  - Ask if anyone's agent tried setting a parent span instead of a root with a link.
- [click] Card 02 reveals `outcome` on `workshop_timed_polls_deliveries_total` and `workshop.poll.id` on the span.
  - Steering answer: `outcome` (`ok`, `retried`, `failed`) is a small closed set, safe as a metric label. `pollId` is unbounded, so it belongs on the span as `workshop.poll.id` and never on a metric.
  - If someone put `pollId` on a metric, ask how many time series a busy day of Polls creates.
  - If asked about `isolate`: it is the one deliberate exception in `Telemetry.record`, so Prometheus can tell a Worker isolate restart from an idle counter.
- [click] Card 03 reveals `workshop_webhook_received_total` above closed, and why tests still passed.
  - Steering answer: metrics spotted it first (`workshop_webhook_received_total` hit 2 per closed run) before anyone read a log. TraceQL explained why: `traceparent` crossed the HTTP hop and placed `POST /api/dev/webhook` under the failed `ResultsSink.deliver` span (1 s timeout against a 1.5 s cold receiver). LogQL confirmed two stored deliveries for the same Poll.
  - Why tests passed: `RecordingResultsSink` fails cleanly without side effects, whereas a real webhook can store the payload and time out on the response.
- [click] Card 04 reveals `workshop_timed_polls_started_total` above closed plus failed, and why traces alone cannot tell.
  - Steering answer: counters caught the vanished run (`started > closed + failed`). Calling `state.abort()` killed the Durable Object before its `state.waitUntil` exporters flushed, so `TimedPolls.start` and every Durable Object span vanished. The Worker's HTTP trace still arrived with only `Auth.facilitator` under it, which looks identical to a run still in flight.
  - If asked about production: in local dev, `started` survives eviction because Worker and Durable Object share one isolate and metrics registry. Deployed, they run in separate isolates, so an unflushed `started` increment can disappear with the isolate too.
- Close on the teaser (5-minute cliffhanger into the break): both failures come from keeping progress in memory.
  - `Effect.sleep` lives in a fiber that dies with the Durable Object, and the retry loop has no memory of whether the last attempt landed.
  - Teams usually skip durability in a prototype because hand-rolling it takes too much code.
  - After the break, we turn these steps into `Activity` steps in an `effect/workflow`: `DurableClock.sleep` for the wait and an idempotency key for delivery.

→ Break. When we're back, we'll make this service durable.
-->

---

```yaml
class: hero
```

<LogoStack state="still" class="welcome-mark" />
<div class="eyebrow">End of Block 1</div>
<h1><span class="brand">Break</span></h1>
<p class="welcome-sub">Grab a coffee, stretch, and talk to each other</p>

<!--
- 30-minute break (15:45 to 16:15). Back at 16:15 sharp.
  - Block 2 picks up straight from the two Exercise 2 failures.
- Leave `pnpm dev` running or stop it; nothing needs to stay up over the break.
- Unfinished Exercise 2 is fine.
  - Block 2 starts cleanly from `exercise/3-workflow`, which already sits on top of `exercise/2-telemetry-solution`.
- Prompts for hallway chat:
  - What your agent got right on the first try.
  - Where `pnpm check` pushed back.
  - What telemetry caught that the unit tests missed.

→ After the break: Block 2, Lecture 4 ("Durable by default"), turning this fragile v1 into a durable workflow.
-->
