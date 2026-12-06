```yaml
clicks: 3
class: code
```

<div class="eyebrow">Metrics</div>

# The agent's loop: metric, trace, log

<AgentLoopZoom :step="$clicks" />

<!--
- Exercise 2's agent loop: three signals, each narrowing the last
- [click] Metric first: spot the gap without reading a log
  - Two counters should match: every closed poll delivered once
  - Four polls closed, eight received by the webhook; the gap is the bug report
- [click] Trace next: TraceQL finds runs on the wrong side of the gap
  - Delivery failed with a timeout, yet the webhook request arrived under it (nested because traceparent crossed the hop)
  - Followed by the retry, which got through, and a second arrival
  - The receiver's span outlasts the timed-out attempt: it stored the results, then answered late
- [click] Logs last: inspect the payload under that span
  - Trace says it happened; logs show "Webhook stored Poll 7" with the same results twice, two seconds apart
  - Proves a duplicate delivery, not two polls
→ Next: the same three steps as the commands the agent actually runs.
-->

---

```yaml
clicks: 3
class: code
```

<div class="eyebrow">Metrics</div>

# The same loop, in gcx

<AgentLoopPanes :step="$clicks" />

<!--
- Three gcx commands from docs/agents/telemetry.md against the local Grafana stack
  - PromQL, then TraceQL, then LogQL
  - Agent gets JSON; slide shows table view (numbers are illustrative; you'll get your own in the exercise)
- [click] PromQL shows the imbalance across isolates
  - Sums two counters that should match: 4 timed polls closed, 8 webhooks received
  - last_over_time keeps an earlier isolate's count; a plain sum drops it five minutes after a reload
  - Every closed poll delivered twice, found with no log read yet
- [click] TraceQL runs a structural query for those runs
  - Finds a failed ResultsSink.deliver span with the webhook's server span nested under it (4 runs, one per closed poll)
  - Sender thinks it failed while the receiver got it; only works because traceparent crossed the hop
- [click] LogQL takes one trace id to inspect the payload
  - Same poll, same results, logged under two different spans two seconds apart
  - Confirms a duplicate delivery, not two polls
- Same three steps work in production or hosted backends
  - Works without a container runtime; only the tool changes (that platform's query UI or CLI instead of gcx)

→ Your turn: Exercise 2.
-->
