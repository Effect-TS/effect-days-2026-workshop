```yaml
clicks: 3
class: code
```

<div class="eyebrow">Metrics</div>

# The agent's loop: metric, trace, log

<AgentLoopZoom :step="$clicks" />

<!--
- This is the loop the agent runs in Exercise 2: three signals, three queries, each one narrowing the last.
- [click] Start with the metric. Two counters that should match: every closed poll is delivered once. Four polls closed, the webhook received eight. That gap is a bug report, and nobody read a log to get it.
- [click] Fall through the gap into a trace. A TraceQL query finds the runs on the wrong side of it: a delivery that failed with a timeout, and under it the webhook request that arrived anyway. It's under it because traceparent crossed the hop. Then the retry, and a second arrival.
- [click] Fall through that span into its logs. The trace says it happened; the logs carry the payload. Same poll, same results, stored twice a second apart. That's a duplicate delivery, not two polls.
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
- This is exactly what the agent does in Exercise 2: three gcx commands, from docs/agents/telemetry.md, against the local Grafana stack. PromQL, then TraceQL, then LogQL. The agent gets the same results as JSON; this is the table view.
- [click] The metric shows the imbalance. Two counters that should match, summed across isolates: 4 timed polls closed, 8 webhooks received. Every closed poll was delivered twice. No log read yet.
- [click] TraceQL finds runs on the wrong side of it: a ResultsSink.deliver span that failed, with the webhook's server span under it. The sender thinks it failed; the receiver got it. That structural query only works because traceparent crossed the hop. Four runs, one per closed poll.
- [click] Take one trace id into the logs. The logs carry the payload: same poll, same results, two different spans a second apart. A duplicate delivery, not two polls.
- The same three steps work in production, and on a hosted backend if you have no container runtime. Only the tool changes: that platform's query UI or CLI instead of gcx.
- The numbers here are illustrative; in the exercise you'll get your own.

→ Your turn: Exercise 2.
-->
