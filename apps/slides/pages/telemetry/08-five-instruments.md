```yaml
clicks: 1
class: code
```

<div class="eyebrow">Metrics</div>

# Five instruments, five questions

<InstrumentsPanel :step="$clicks" />

<!--
- Traces explain one run; metrics answer questions across all runs.
  - Effect ships five metric instruments. Pick the instrument that matches the question you want to ask.
  - Four dashboard widgets sit at zero, ready to watch a simulated burst of Timed Polls.
- [click] One scripted run of 24 Timed Polls drives all four instruments live at once.
  - `Metric.counter`: how many Timed Polls started, closed, and delivered. Odometers only move up. `apps/workshop/src/server/Telemetry.ts` creates counters with `{ incremental: true }`.
  - `Metric.gauge`: how many timers are waiting right now. The needle rises as polls start and drops as they close. In `apps/workshop/src/server/LiveUpdates.ts`, `liveStreams` uses `Metric.modify` with `+1` and `-1` as streams open and close.
  - `Metric.histogram`: how long delivery takes against the sink's timeout. Choose bucket boundaries up front and place one at the timeout. The widget uses `Telemetry.broadcastDuration` boundaries from `5 ms` to `2.5 s`, with the dashed red `timeout 1 s` line after `1k` and timed-out attempts filling the red bucket past it.
  - `Metric.frequency`: which string outcomes we see, `ok`, `retried`, or `failed`. Keeps a counter per string, and `preregisteredWords` shows all three at zero before the first event arrives.
  - Note for Exercise 2 if asked: `OtlpMetrics` exports `Metric.frequency` under a fixed `key` attribute, so Exercise 2 counts delivery outcomes with `Metric.counter` plus `Metric.withAttributes` to get a named `outcome` label and `Telemetry.count`'s `isolate` label.
- The fifth instrument also measures delivery duration, for a different question.

→ Next: the summary.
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
- `Metric.summary` keeps recent observations in memory and computes exact quantiles on read.
  - Unlike a histogram, you do not choose bucket boundaries up front.
  - Top-right definition takes three required options: `maxAge` sets how long an observation stays in the window, `maxSize` caps the ring buffer and overwrites the oldest entry, and `quantiles` lists ranks from `0` to `1`. Whichever limit bites first sets the window; here `1 minute` and `200` samples.
  - Top-left chart shows the last 60 seconds of fast deliveries, with dashed lines for `p50`, `p95`, and `p99`. On read, Effect sorts the observations still in the window and takes `samples[Math.ceil(q * n) - 1]`. That is an exact rank, not a bucket estimate.
  - The box under the code shows `yield* Metric.value(summary)` live, aligning its `[quantile, value]` pairs with the readouts on the left, plus lifetime `count`, `min`, `max`, and `sum` matching the `since start` footer.
- [click] The clock starts scrolling; a slow spell hits the `1 s` timeout, pushes `p99` and `p95` to `1004 ms`, then ages out after a minute.
  - Deliveries enter at `now` on the right and drop off past `-60 s` on the left.
  - When the receiver slows down, red timeout bars push `p99` and `p95` up to `1004 ms` while `p50` barely moves. Once those bars pass `-60 s`, the quantiles fall back down.
  - Point at `since start` along the bottom: `max` stays pinned at `1004` after `p99` recovers. Only quantiles are windowed; `count`, `min`, `max`, and `sum` are lifetime totals.
- [click] Two bottom cards appear comparing multi-isolate aggregation: histogram `counts add up` to `4 late`, while summary `quantiles don't add up` with `1004 + 96 = ?`.
  - Histogram buckets are plain counts, so Prometheus sums them across isolates to compute exact fleet counts past a timeout or fleet percentiles.
  - Summary quantiles are computed inside one isolate and cannot be merged across isolates: averaging `1004` and `96` is not a fleet `p99`, and adding them means nothing.
  - `OtlpMetrics` exports summaries as cumulative data points with `count`, `sum`, and `quantileValues`, omitting `min` and `max`. Prometheus stores one series per quantile per isolate.
  - Cloudflare Workers runs many isolates flushing independent windows, so this app uses `Metric.histogram`. Summaries fit a single long-running process like one Node server, or in-process tests where `Metric.value` gives exact quantiles with no backend.
  - Note on `Metric.timer`, shown in the histogram card's subtitle: it is a `Metric.histogram` over `Duration` in milliseconds, not a summary. It adds `time_unit: "milliseconds"` and defaults to 35 exponential boundaries from `0.5 ms`, so pass custom `boundaries` when you care about a sink timeout.

→ One trap applies to every one of these instruments: the labels you put on them.
-->
