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
- Three steps, in order
  - First: instrument the service and test metrics in-process with no backend
  - Second: run the app and have your agent find a bug in the telemetry
  - Third: evict the Durable Object mid-wait to see a dropped run
- Starter branch contents
  - Exercise 1's solution, a Facilitator endpoint to start a Timed Poll, a webhook sink, and a slow dev-only webhook receiver
- Telemetry stack setup
  - Needs the local Grafana stack from the setup slide, started in a container by pnpm dev
  - No container runtime: point apps/workshop/.env at a hosted backend and use its query tools instead of gcx
- Timing: 20 minutes: 10 to build with your agent, 5 to compare with your neighbours, 5 to discuss as a room
  - Guide your agent instead of doing it by hand; it reads docs/agents/telemetry.md to learn how to query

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
- Start on exercise/2-telemetry with pnpm dev
  - Brings up the app and local Grafana stack (readiness check in docs/agents/telemetry.md)
  - pnpm timed-poll starts a Timed Poll via POST /api/facilitator/polls/:pollId/timer on a Poll of its own, 10 seconds by default so telemetry arrives quickly
  - Later runs reuse that Poll; --new-poll adds a fresh one
  - It waits for the Poll to close and prints its status; no pnpm seed needed
- Two rules the metrics check (from the handout)
  - Every started Timed Poll closes or fails: started equals closed plus failed
  - Every closed Poll is delivered once: delivered equals closed
  - Any mismatch means something is broken
- Step 1, first part: detach PollTimer.run's span from the starting request
  - run already runs in the background under state.waitUntil, but its span still attaches to the ~10 ms request
  - Give it root: true and a link back to that request, as on the background-work slide
- Step 1, second part: add metrics and assert them in-process
  - Counters: workshop.timed_polls.started, .closed, .failed, plus workshop.timed_polls.deliveries with an outcome label (ok, retried, failed)
  - Millisecond histogram: workshop.timed_polls.delivery.duration
  - Keep poll id off metrics; put it on the span as workshop.poll.id
  - Assert values in existing tests with Telemetry.value(metric, labels) (runs in-process in under a second, no backend)
- Step 2: find the duplicate delivery with your agent
  - Run pnpm timed-poll a few times, then ask why the webhook received more deliveries than Polls closed
  - PromQL: workshop_webhook_received_total exceeds workshop_timed_polls_closed_total, two received per closed run
  - Every delivery shows outcome="retried": the first attempt timed out, the retry got through
  - TraceQL: failed ResultsSink.deliver with the receiver's span under it
  - Logs: same results stored twice, even though the tests still pass
- Step 3: evict mid-wait with pnpm timed-poll --evict
  - Calls the dev evict route halfway through the wait
  - Poll stays active on the Dashboard, started goes past closed plus failed, and the Worker's request trace has only its auth span: no TimedPolls.start from the Durable Object
  - Don't fix it yet; we'll handle durability in the next block
- Stuck? Check exercise/2-telemetry-solution for a step 1 reference after trying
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
- The last 5 minutes, as a room, after 5 in small groups: get two or three answers per card
- [click] Shows own root plus link, proved by PollTimer.run. Ask the room first.
- The trace: own root with a link back to the ~10 ms request
  - Before: the bar ran 10 seconds past its finished parent
  - Ask if anyone's agent tried a parent instead
- [click] Shows outcome on the deliveries counter, poll id on the span. Ask the room first.
- The labels: outcome on the deliveries counter, poll id on the span
  - outcome is a small closed set; poll id is unbounded
  - If someone put pollId on a metric, ask how many series a day of polls creates
- [click] Shows received above closed and why tests passed. Ask the room first.
- The duplicate: metric caught it first, trace explained why
  - received went above closed before anyone looked at a log
  - traceparent crossed the hop and put the receiver's span inside the failed delivery
  - The receiver was cold: it stored the results, then answered after the 1-second timeout
  - Tests still passed because the test sink fails cleanly without delivering, while a real webhook can accept the request and time out on the response
- [click] Shows started above closed plus failed, and what the trace alone shows. Ask the room first.
- The vanished run: counters caught it, trace couldn't
  - started went past closed plus failed
  - Trace alone shows a Worker request with nothing from the Durable Object under it, identical to a call still running
- The teaser: both failures come from keeping progress in memory
  - Sleep lives in a fiber that dies with the Durable Object; retry doesn't know if the last attempt landed
  - Prototypes usually skip this because durability takes a lot of code
  - After the break we turn the steps into Activities in an @effect/workflow: durable clock for the sleep, idempotency key for delivery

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
- 30 minutes, back at 16:15 sharp
  - Block 2 starts from the trace you just made
- Leave pnpm dev running if you like
  - Nothing needs to stay up over the break
- Good things to talk about
  - What your agent got right first time
  - Where the checks pushed back
  - What telemetry showed that the tests didn't
- Unfinished Exercise 2 is fine: Block 2 starts from the solution branch

→ After the break: from fragile v1 to durable by default.
-->
