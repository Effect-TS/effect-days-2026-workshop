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
- Three steps, in order. First, instrument the service and test the metrics in-process with no backend. Then run the app and have your agent find a bug in the telemetry. Last, evict the Durable Object mid-wait to see what a dropped run looks like.
- The starter branch includes Exercise 1's solution plus a Facilitator endpoint to start a Timed Poll, a webhook sink, and a dev-only webhook receiver that responds slowly.
- You need the local Grafana stack from the setup slide, which pnpm dev starts in a container. If you don't have a container runtime, point the app at a hosted backend in apps/workshop/.env and use that platform's query tools instead of gcx.
- 15 minutes to work, 5 to compare. Guide your agent instead of doing it by hand. It reads docs/agents/telemetry.md to learn how to query.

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
    <em>Make <code>run</code> its own trace, with a link back. Count started, closed, failed and deliveries; time each delivery.<br>Done: the tests assert them with <code>Metric.value</code></em>
  </li>
  <li>
    <b>Find the duplicate delivery</b>
    <span class="mono">pnpm timed-poll, then ask your agent</span>
    <em>Done: the trace that explains <code>received &gt; closed</code></em>
  </li>
  <li>
    <b>Evict it mid-wait</b>
    <span class="mono">pnpm timed-poll --evict</span>
    <em>Done: <code>started &gt; closed + failed</code>, and a trace with nothing under its RPC call</em>
  </li>
</ol>
<div class="ex-term">

```bash
git switch exercise/2-telemetry

pnpm dev          # the app + local Grafana stack
pnpm timed-poll   # run a 10 s Timed Poll

# the rules your metrics check:
#   started   = closed + failed
#   delivered = closed
```

<div class="ex-given">
  <p>What's already implemented:</p>
  <ul>
    <li>A Facilitator endpoint that starts a Timed Poll</li>
    <li><code>ResultsSink.layerWebHook</code></li>
    <li>A dev webhook receiver, and a dev route that evicts the Durable Object</li>
  </ul>
</div>
</div>
</div>

<!--
- Switch to the branch and run pnpm dev. It brings up the app and the local Grafana stack, and docs/agents/telemetry.md shows how to check it's ready. pnpm timed-poll starts a Timed Poll on a seeded Poll through the new Facilitator endpoint, POST /api/facilitator/polls/:pollId/timer, with a 10-second limit so you don't wait long for telemetry.
- The two rules on the right are what the metrics check. Every Timed Poll that starts should either close or fail, so started equals closed plus failed. Each closed Poll should also be delivered once, so delivered equals closed. If either pair stops matching, something is broken.
- Step 1, first part: run already executes in the background under state.waitUntil, but its span still attaches to the 20 ms request that started it. Give it root: true and a link back to that request, as on the background-work slide.
- Step 1, second part: add the counters workshop.timed_polls.started, .closed and .failed, plus workshop.timed_polls.deliveries with an outcome label (ok, retried, failed), and a millisecond histogram workshop.timed_polls.delivery.duration. Keep the poll id off the metrics and put it on the span as workshop.poll.id instead. Then assert the values in the existing tests with Metric.value. Those tests still run in-process in under a second, with no backend.
- Step 2: run pnpm timed-poll a few times, then ask your agent why the webhook received more deliveries than Polls closed. It should work through the signals from the lecture. PromQL shows workshop_webhook_received_total higher than workshop_timed_polls_closed_total, TraceQL finds a failed ResultsSink.deliver with the receiver's span under it, and the logs show the same results stored twice, even though the tests still pass.
- Step 3: pnpm timed-poll --evict calls the dev evict route halfway through the wait. The Poll stays active on the Dashboard, started goes past closed plus failed, and the trace shows the Worker's request with nothing under its RPC call. Don't fix it yet. We'll handle it in the next block.
- Stuck? exercise/2-telemetry-solution has a reference solution for step 1. Look after you've tried.
-->

---

```yaml
class: code
```

<div class="eyebrow">Exercise 2</div>

# Discussion

<div class="ex-discuss">
  <div class="panel">
    <div class="panel-head"><span>01</span> The trace</div>
    <p>What did a run's trace look like before <code>root: true</code>? What does the link let you do now?</p>
  </div>
  <div class="panel">
    <div class="panel-head"><span>02</span> The labels</div>
    <p>Which labels did you put on the delivery metrics, and what went on the span instead?</p>
  </div>
  <div class="panel">
    <div class="panel-head"><span>03</span> The duplicate</div>
    <p>Which signal showed it first? Why did every test still pass?</p>
  </div>
  <div class="panel">
    <div class="panel-head"><span>04</span> The vanished run</div>
    <p>What told you a run was gone? What would the trace alone have shown?</p>
  </div>
</div>

<p class="ex-teaser">The timer died with the Durable Object, and the retry delivered twice. What would it take for a multi-step service to survive both?</p>

<!--
- 5 minutes. Get two or three answers per card.
- The trace: before, the run hung off the 20 ms request, so one bar ran 10 seconds past its parent. Now it gets its own trace, and its link points back to the request that started it. Did anyone's agent try a parent instead?
- The labels: put outcome on the deliveries counter since it's a small closed set, and put the poll id on the span. If someone put pollId on a metric, ask how many series that creates after a day of polls.
- The duplicate: the metric caught it first because received went above closed before anyone looked at a log. The trace explained why, since traceparent crossed the hop and put the receiver's span inside a failed delivery. The tests still passed because the test sink fails cleanly without delivering anything, while a real webhook can accept the request and then time out on the response.
- The vanished run: started went past closed plus failed. Looking only at the trace, you see a Worker request with nothing under its RPC call, which looks the same as a call that's still running. You need the counters to know the run is gone.
- The teaser: both failures happen because the service keeps its progress in memory. The sleep lives in a fiber that dies with the Durable Object, and the retry doesn't know whether the last attempt landed. Prototypes usually skip this because durability takes a lot of code. After the break we'll fix both by turning the steps into Activities in an @effect/workflow. The sleep uses a durable clock, and delivery gets an idempotency key.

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
- 30 minutes. Back at 16:15 sharp: Block 2 starts from the trace you just made.
- Leave pnpm dev running if you like, but nothing needs to stay up over the break.
- Good things to talk about: what your agent got right first time, where the checks pushed back, and what the telemetry showed that the tests didn't.
- If your Exercise 2 isn't finished, don't worry: Block 2 starts from the solution branch.

→ After the break: from fragile v1 to durable by default.
-->
