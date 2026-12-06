```yaml
clicks: 2
class: code
```

<div class="eyebrow">Why v1 breaks</div>

# What durability costs by hand

<Dur03v3Todos :step="$clicks" />

<!--
- Prototypes skip durability because hand-rolling it is expensive
  - Left: Exercise 2's v1 `PollTimer.ts` with two TODO comments for the two failures
  - Most prototypes ship with `Effect.sleep` and those TODOs left in
- [click] "Survive eviction" expands into four pieces
  - A `poll_runs` table tracking step status and wake time
  - A Durable Object alarm (`ctx.storage.setAlarm`) to wake the isolate when the timer expires
  - Resume code in `alarm()` that loads the row and skips finished steps
  - Cleanup so finished runs don't grow the table forever
- [click] "Don't deliver twice" adds two more
  - Persist a delivery key before attempt 1 so a resumed isolate finds the same key
  - Send it as `Idempotency-Key` on every retry and resume; a fresh key per attempt won't dedupe
  - Receiver still has to dedupe on that header (covered on slide 8)
- An agent will generate all six pieces on request, and subtle crash bugs slip past tests
  - Ordering matters: crash between a side effect and its status write, or set the alarm before saving the row
  - Proving it works means testing crashes between every pair of steps

→ What if the shape of the code gave you all of that? Start with a Workflow.
-->
