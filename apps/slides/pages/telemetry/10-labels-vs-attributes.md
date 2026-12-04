```yaml
clicks: 3
class: code
```

<div class="eyebrow">Metrics</div>

# Beware cardinality

<CardinalitySeries :step="$clicks" />

<!--
- Deliveries counter from Exercise 2 with no labels: one series, one line
- [click] Add a closed-set label (outcome): one line becomes three
  - Values are ok, retried, failed; each value gets its own time series
  - Bounded and known up front, giving three comparable lines
- [click] Add an unbounded label (poll id): cardinality explodes
  - Every poll gets its own series that lives a minute and sits in the index forever
  - Same for participant ids, emails or URLs: chart turns to solid colour and the backend bill goes with it
- [click] Put poll id on the span as workshop.poll.id instead
  - A span is one event, so any attribute value is free and TraceQL still finds every run of poll 7
  - Keep metric labels to small closed sets: outcome here, and role in LiveUpdates (live streams and broadcast messages counted per participant, poll or presentation via Metric.withAttributes)
- One accepted exception (amber panel): isolate
  - Telemetry.record adds it to every metric
  - Counters live in isolate memory, restart from zero in new isolates, and export without a start time
  - Without isolate, backends can't tell a restart from a counter that didn't move, so counters lie; worth the extra series per Cloudflare isolate start
- Rule of thumb: filter = label, look up = attribute
  - If you'd filter by it in a dashboard, it's a label; if you'd look it up, it's an attribute

→ So we have metrics that show the imbalance, and traces that carry the ids. How does the agent get from one to the other?
-->
