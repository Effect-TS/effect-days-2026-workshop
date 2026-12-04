```yaml
clicks: 1
class: code
```

<div class="eyebrow">Metrics</div>

# Five instruments, five questions

<InstrumentsPanel :step="$clicks" />

<!--
- Traces explain one run; metrics answer questions about all runs
  - Pick an Effect instrument by the question you're asking
- [click] One simulated busy Timed Poll feeding four instruments at once
  - Counter: how many timed polls started, closed, delivered (only goes up; Telemetry.ts uses Metric.counter with incremental: true)
  - Gauge: how many timers are waiting right now (goes up and down; liveStreams in Telemetry.ts uses Metric.modify with +1 and -1 as streams open and close)
  - Histogram: how long delivery takes (choose bucket boundaries, putting one at the sink's timeout; shown with broadcastDuration boundaries, 5 ms to 2.5 s, red bucket = 1-second timeout hits)
  - Frequency: which outcomes we see, ok, retried or failed (counter per string; preregisteredWords shows all three at zero before the first event)
- The fifth instrument also measures delivery time, for a different question

→ The summary.
-->

---

```yaml
clicks: 2
class: code
```

<div class="eyebrow">Metrics</div>

# Summary: quantiles over time

<InstrumentsSummary :step="$clicks">
<template #code>

<!-- dprint-ignore -->
```ts
const summary = Metric.summary(
  "workshop.timed_polls.delivery.duration", {
    maxAge: "1 minute",
    maxSize: 200,
    quantiles: [0.5, 0.95, 0.99]
  })
```

</template>
</InstrumentsSummary>

<!--
- A summary keeps recent observations and computes exact quantiles on read
  - Contrasts with histograms, which count observations into buckets chosen up front
  - Right-hand definition requires all three options: maxAge (how long an observation counts), maxSize (ring buffer cap overwriting oldest), quantiles (0 to 1)
  - Whichever limit bites first sets the window; here 1 minute, and 200 is plenty at this rate
  - Computed on read by sorting what's still in the window and taking a rank (exact, not a bucket estimate; with ~40 values, p99 is simply the largest)
  - yield* Metric.value(summary) returns [quantile, value] pairs plus count, min, max and sum; the chart draws those exact numbers directly
- [click] Watch p99 react to slow deliveries, then forget
  - Deliveries arrive on the right and age out on the left
  - Receiver gets slow, deliveries hit the 1-second timeout, p99 jumps to the timeout while p50 barely moves
  - After a minute the slow ones age out and p99 comes back down
  - count, min, max and sum don't forget: they're lifetime totals, so max stays at the timeout after quantiles recover (only quantiles are windowed)
- [click] Why this app uses a histogram instead of a summary
  - Histogram buckets are counts, so backends sum them across isolates to compute fleet percentiles or exact counts past a timeout boundary
  - Summary quantiles are computed inside one process (exact for that isolate's last minute, nothing more) and can't be combined across isolates: averaging isn't a p99, adding means nothing
  - OTLP export sends cumulative summary data points with count, sum and quantiles (min and max aren't sent); Prometheus stores one series per quantile plus _count and _sum, per isolate
  - On Workers we run many isolates, each flushing its own window, so nobody can merge them; histograms are the right choice here
  - Summaries fit one long-running process (Node server or single worker you run yourself) and tests (Metric.value gives exact quantiles in-process with no backend)
- Note on Metric.timer: it's a histogram, not a summary
  - Takes a Duration, records milliseconds, adds a time_unit attribute, and defaults to exponential boundaries from 0.5 ms
  - For a sink's timeout, pass your own boundaries

→ One thing to watch with every one of these instruments: the attributes you put on them. Each new combination of attribute values is a new series.
-->
