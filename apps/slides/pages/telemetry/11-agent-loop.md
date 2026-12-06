```yaml
clicks: 3
class: code
```

<div class="eyebrow">Metrics</div>

# The agent's loop: metric, trace, log

<AgentLoopZoom :step="$clicks" />

<!--
- Three stacked planes in side view: `metric`, `trace`, and `log`.
  - This is the loop your agent runs in Exercise 2. Each signal narrows the search for the next one so the agent never scans raw logs blind.
- [click] Camera swings onto the `metric` plane, ringing the red shaded gap between `received 8` and `closed 4`.
  - Compares `workshop_webhook_received_total` against `workshop_timed_polls_closed_total` across four Timed Poll runs.
  - Every closed Poll should deliver once. `8` received for `4` closed is the bug report, spotted before reading a single log line.
- [click] Camera dollies into the `trace` plane for `PollTimer.run · 7c1e0a9d…`, ringing the failed red `ResultsSink.deliver` marked `✕ timeout` and the violet `POST /api/dev/webhook` bar stretching past it.
  - TraceQL finds the runs on the wrong side of the counter gap.
  - Because `traceparent` crossed the HTTP hop, `POST /api/dev/webhook` nests under the failed `ResultsSink.deliver` span. The receiver's bar outlasts the `1 s` timeout: the cold receiver stored the payload, slept `1.5 s`, and answered late.
  - Two seconds after attempt 1 started, `1 s` timeout plus `1 s` exponential backoff, the retry hits a warm receiver that answers immediately.
- [click] Camera dollies into the `log` plane for `trace_id=7c1e0a9d…`, showing two `INFO` rows two seconds apart at `14:28:51` and `14:28:53` under two different `span_id` values.
  - Both lines read `Webhook stored Poll 7` with identical pink payload chips: `"Tabs or spaces?"` and `Tabs: 12, Spaces: 5`.
  - The trace proved two requests reached the receiver; the logs prove both stored the same Poll's results twice, not two separate Polls.

→ Next: the exact three commands the agent runs to do this.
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
- Three collapsed terminal headers lay out the plan up front: `1 metric · PromQL`, `2 trace · TraceQL`, and `3 log · LogQL`.
  - These are the exact three `gcx` commands from `docs/workshops/afternoon/exercises/2-telemetry.md`, run from the repo root so `gcx` reads `.gcx.yaml` and targets `lgtm-local`. `docs/agents/telemetry.md` covers the stack setup and span naming conventions.
  - Commands pass `-o table` here so the output is readable on screen; the numbers, trace ids, timestamps, and Poll 7 are illustrative.
- [click] Pane `1 metric · PromQL` opens with finding `8 received for 4 closed`.
  - Runs `gcx metrics query -o table` with `sum by (__name__) (last_over_time({__name__=~"workshop_(timed_polls_closed|webhook_received)_total"}[30m]))`.
  - Prints `4` for `workshop_timed_polls_closed_total` in green and `8` for `workshop_webhook_received_total` in red.
  - Why `last_over_time(...[30m])`: each Worker reload starts a new `isolate` series, and a plain instant `sum` drops an older isolate 5 minutes after its last sample. Avoid `increase()` too, because counters export with no initial zero sample and `increase()` misses the first increment.
- [click] Pane `2 trace · TraceQL` opens with finding `failed deliveries that arrived`.
  - Runs `gcx traces query --since 30m -o table '{ name = "ResultsSink.deliver" && status = error } >> { name = "POST /api/dev/webhook" }'`.
  - Returns four `PollTimer.run` traces around `12.06s` each, one per closed Poll, highlighting `TRACE_ID` `7c1e0a9d4f2b48e1a3d5f60b9e2c4a17` in amber.
  - The `>>` descendant filter only works because `traceparent` crossed the HTTP hop and placed `POST /api/dev/webhook` under the failed `ResultsSink.deliver`.
- [click] Pane `3 log · LogQL` opens with finding `the same results, stored twice`.
  - Runs `gcx logs query --since 30m -o table '{service_name="workshop"} | trace_id="7c1e0a9d4f2b48e1a3d5f60b9e2c4a17"'`.
  - Prints two `info` lines two seconds apart, `14:28:51.009Z` and `14:28:53.012Z`, both carrying the identical pink payload `Poll 7 "Tabs or spaces?": Tabs: 12, Spaces: 5 (total 17)`.
- The same three steps work in production and on hosted OTLP backends.
  - If you set `OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_EXPORTER_OTLP_HEADERS` instead of running a container, only the query tool changes; the metric, trace, log loop stays the same.

→ Your turn: Exercise 2. Instrument `PollTimer`, then let your agent run this loop.
-->
