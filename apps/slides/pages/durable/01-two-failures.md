```yaml
clicks: 2
class: code
```

<div class="eyebrow">Why v1 breaks</div>

# Two failures, one cause

<Dur01v3Timeline :step="$clicks" />

<!--
- Exercise 2 surfaced two failures in the Timed Poll
  - Both lanes show the same five steps on Exercise 2's 10-second timer: `activate`, `wait · 10 s`, `close`, `snapshot`, and `deliver`
  - Each run broke at a different step, so they look unrelated
- [click] Top lane animates the vanished run (`pnpm timed-poll --evict`)
  - `activate` finishes and `wait · 10 s` starts, then the red `evicted` line cuts it off mid-wait via `state.abort()`
  - `close`, `snapshot`, and `deliver` fade out and never run; the Poll stays `active` on the Dashboard
  - The Worker trace only holds `POST /api/facilitator/polls/:pollId/timer` and `Auth.facilitator`, with nothing from the Durable Object because its `state.waitUntil` exporters never flushed
  - The red badge shows how counters caught it: `workshop_timed_polls_started_total` went above `closed + failed`
- [click] Bottom lane animates the double delivery (`pnpm timed-poll`)
  - Every step runs and the Poll closes, then `deliver` forks into two arrows that both land in `receiver`
  - Attempt 1 hits the cold `POST /api/dev/webhook`, which stores the results and waits 1.5 s before answering, past `ResultsSink.layerWebHook`'s 1 s timeout
  - The retry hits a warm receiver, which answers right away and stores the results a second time (`stored again`)
  - The red badge shows `workshop_webhook_received_total` at double `workshop_timed_polls_closed_total`
  - Note if asked: `12`, `11`, `0`, and `22` are illustrative room counts, not a measurement
- Ask the room: what do these two failures have in common?
  - Pause a few seconds before clicking ahead

→ Both kept their progress in one place, and that place dies with the process.
-->
