```yaml
clicks: 1
class: code
```

<div class="eyebrow">Metrics</div>

# Five instruments, five questions

<InstrumentsPanel :step="$clicks" />

<!--
- A trace answers "why did this run go wrong?". A metric answers a question about all runs at once. Effect has a handful of instruments; pick one by the question you're asking.
- [click] This is one fake run of a busy Timed Poll, feeding all four at once.
- Counter: how many timed polls started, closed, delivered. It only goes up. Our counters in Telemetry.ts are Metric.counter with incremental: true.
- Gauge: how many timers are waiting right now. A value that goes up and down. liveStreams in Telemetry.ts is a gauge, moved by Metric.modify with +1 and -1 as streams open and close.
- Histogram: how long delivery takes. You choose the bucket boundaries, so put one at the sink's timeout. These are broadcastDuration's boundaries, 5 ms to 2.5 s, and the red bucket is every attempt that hit the 1-second timeout.
- Frequency: which outcomes we see, ok, retried or failed. A counter per string; preregisteredWords makes all three show up at zero before the first one happens.
- That's four. The fifth also measures delivery time, but answers a different question about it.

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
- A histogram counts observations into buckets you chose up front. A summary keeps the recent observations themselves and computes quantiles from them: p50, p95, p99, whichever you list.
- The definition on the right. All three options are required: maxAge, how long an observation counts; maxSize, how many it keeps at most, in a ring buffer that overwrites the oldest; and quantiles, numbers between 0 and 1. Whichever limit bites first decides the window. Here it's a minute; 200 is plenty at this rate.
- Each quantile is computed when you read the metric, by sorting what's still in the window and taking a rank. So it's exact, not an estimate from buckets. With about 40 values in the window, p99 is simply the largest one.
- Under the definition is what you get back when you read it: yield* Metric.value(summary) returns quantiles as [quantile, value] pairs, plus count, min, max and sum. Each pair lines up with the readout on the left: the p50, p95 and p99 you see on the chart are exactly the numbers Metric.value hands you. Nothing else is stored; the chart is drawing that value.
- [click] Deliveries keep arriving at the right and age out at the left. Watch p99. The receiver gets slow, deliveries start hitting the 1-second timeout, and p99 jumps to the timeout. p50 barely moves. Then the slow ones get older than a minute, drop out, and p99 comes back down. The summary forgets.
- Look at the readout under the chart: count, min, max and sum don't forget. They're lifetime totals, so max stays at the timeout after the quantiles have recovered. Only the quantiles are windowed.
- [click] That's where it differs from the histogram, and why we use a histogram in this app.
- A histogram's buckets are counts, and counts add up. Each isolate exports its own buckets, the backend sums them, and it can compute any percentile across the fleet afterwards, or answer "how many deliveries took longer than the sink's timeout?" exactly, if you put a boundary there.
- A summary's quantiles are computed inside one process. They're exact for that isolate's last minute, and that's all. Two isolates' p99s can't be combined into a fleet p99: averaging them is not a p99, and adding them means nothing.
- How it leaves the process: Effect's OTLP exporter does export summaries, as an OTLP summary data point with count, sum and the quantile values. Always cumulative, because count and sum are lifetime totals. min and max aren't sent. Prometheus stores that as one series per quantile plus _count and _sum, per isolate.
- On Workers that's the problem: we run many isolates, each exports its own window when its event's telemetry is flushed, and nobody can combine them. So in this app, the histogram is the right choice. A summary earns its place in one long-running process, like a Node server or a worker you run yourself, and in tests: Metric.value gives you the exact quantiles in-process with no backend at all.
- One more you'll see: Metric.timer. It's not a summary. It's a histogram that takes a Duration, records milliseconds and adds a time_unit attribute, with exponential boundaries from 0.5 ms if you don't pass your own. For the sink's timeout, pass your own.

→ One thing to watch with every one of these instruments: the attributes you put on them. Each new combination of attribute values is a new series.
-->
