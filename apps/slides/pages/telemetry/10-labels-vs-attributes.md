```yaml
clicks: 3
class: code
```

<div class="eyebrow">Metrics</div>

# Beware cardinality

<CardinalitySeries :step="$clicks" />

<!--
- One counter, the deliveries counter you'll add in Exercise 2, as the metrics backend draws it. No labels: one time series, one line.
- [click] Add an outcome label: ok, retried, failed. Every label value is its own time series, so the one line becomes three. That's what we want: three lines we can compare, and a closed set we know up front.
- [click] Now add the poll id as a label. Every poll gets its own series, and polls keep coming, so the series never stop multiplying. Each one lives for a minute and then sits in the index forever. Same for anything unbounded: participant ids, emails, URLs. The chart turns into solid colour and the backend's bill goes with it.
- [click] The poll id belongs on the span, as workshop.poll.id. A span is one event, so an attribute can take any value for free, and TraceQL can still find every run of poll 7. The metric keeps small, closed sets: outcome here, role in LiveUpdates, where live streams and broadcast messages are counted per participant, poll or presentation, through Metric.withAttributes.
- The one exception we accept is on the panel in amber: isolate. Telemetry.record adds it to every metric, and the comment says why: counters live in the isolate's memory and restart from zero in a new one, and every event exports them without a start time, so each isolate needs its own series for a backend to tell a restart from a counter that didn't move. That's a new series every time Cloudflare starts an isolate, which is more than we'd like. It's the one high-ish cardinality label we accept, because without it the counters lie.
- Rule of thumb: if you'd filter by it in a dashboard, it's a label. If you'd look it up, it's an attribute.

→ So we have metrics that show the imbalance, and traces that carry the ids. How does the agent get from one to the other?
-->
