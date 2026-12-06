```yaml
clicks: 3
class: code
```

<div class="eyebrow">Metrics</div>

# Beware cardinality

<CardinalitySeries :step="$clicks" />

<!--
- `deliveries{ }` with no labels produces `1 series`, one grey line on the chart for `all deliveries`.
  - Right-hand cards split the two places metadata can go: `Metric labels` for small closed sets, `Span attributes` for any value.
- [click] Green `outcome` chip slides into `deliveries{ outcome }`, `3 series` appears, and the line splits into `ok`, `retried`, and `failed`.
  - A closed set known up front gives three comparable lines and bounded storage.
  - Same pattern for `role` in `apps/workshop/src/server/LiveUpdates.ts`: `participant`, `poll`, and `presentation`, attached with `Metric.withAttributes` on `liveStreams`, `broadcastMessages`, and `sendFailures`.
- [click] Red `poll.id` chip slides into the query, count turns red `3 × every poll series`, the chart floods with colour, and a red `poll.id` row with `∞` appears under `Metric labels`.
  - Every label combination creates its own time series. An unbounded id starts a short-lived series for every Poll that sits in the index long after the Poll finishes.
  - Same explosion for participant ids, emails, request ids, or raw URLs: the chart turns unreadable and the metrics bill grows with it.
- [click] `poll.id` drops off the query, the chart returns to `3 series`, `poll.id` strikes through with `moved to the span ↓`, and `workshop.poll.id: 7` lights up emerald under `Span attributes`.
  - A span is a single event, so arbitrary values add no series cardinality, and TraceQL still finds every run for Poll 7.
- Point out the amber `isolate` row under `Metric labels`: our one accepted exception.
  - `Telemetry.record` and `Telemetry.count` in `apps/workshop/src/server/Telemetry.ts` add a lazy UUID per Workers isolate.
  - Counters live in isolate memory, restart from zero in a new isolate, and export without a start time. Without `isolate`, Prometheus cannot tell a restart from an idle counter. A few series per isolate start is worth honest totals.
- Rule of thumb: filter on a dashboard = metric label, look up one item = span attribute.

→ Now we have metrics that spot an imbalance and traces that carry the ids. How does the agent move from one to the other?
-->
