```yaml
clicks: 2
class: code
```

<div class="eyebrow">Why v1 breaks</div>

# Two failures, one cause

<Dur01v3Timeline :step="$clicks" />

<!--
- Exercise 2 surfaced two failures in the Timed Poll
  - Same five steps in both lanes, using Exercise 2's 10-second timer
  - Each run broke at a different step, so they look unrelated
- [click] The vanished run: `pnpm timed-poll --evict`
  - Poll activates, sleep starts, then `state.abort()` evicts the Durable Object mid-wait
  - Close, snapshot, and deliver never run; the Poll stays active on the Dashboard
  - Trace holds the Worker request with nothing from the Durable Object
  - Counters caught it: `workshop_timed_polls_started_total` went above `closed + failed`
- [click] The double delivery: a plain `pnpm timed-poll`
  - Every step runs and the Poll closes normally
  - Attempt 1 hits the cold receiver, which stores the results and answers after 1.5 s, past the sink's 1 s timeout
  - The retry fires, and the receiver stores the results again
  - `workshop_webhook_received_total` landed at double `workshop_timed_polls_closed_total`
  - Flag: `12`, `11`, and `22` on screen are illustrative room counts, not a measurement
- Ask the room: what do these two failures have in common?
  - Pause a few seconds before clicking ahead

→ Both kept their progress in one place, and that place dies with the process.
-->
