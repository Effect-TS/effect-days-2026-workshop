```yaml
clicks: 2
class: code
```

<div class="eyebrow">Why v1 breaks</div>

# What durability costs by hand

<Dur03v3Todos :step="$clicks" />

<!--
- Prototypes skip durability because hand-rolling it is expensive, not because teams are lazy
  - Left panel trims Exercise 2's v1 `PollTimer.ts` and adds two illustrative `TODO` comments for the two failures
  - Most prototypes ship with `Effect.sleep` and those `TODO`s left in
- [click] `// TODO: survive eviction` lights up and expands into four pieces on the right
  - A `poll_runs` table storing `poll_id`, `step`, `status`, and `wake_at`
  - A Durable Object alarm (`ctx.storage.setAlarm(wakeAt)`) to wake the isolate when the wait expires
  - Resume logic in `alarm()` that loads the row and continues at `run.step`, skipping finished steps
  - Cleanup (`DELETE FROM poll_runs WHERE status = 'done'`) so finished runs do not grow the table forever
- [click] `// TODO: don't deliver twice` lights up and expands into two more pieces
  - Save a delivery key in storage before attempt 1 (`INSERT INTO deliveries (run_id, key)`) so a resumed isolate finds the same key
  - Send that key in the `Idempotency-Key` header on every retry and resume; a fresh key per attempt will not dedupe
  - The receiver still has to dedupe on that header (covered on the Idempotency keys slide)
- An agent will generate all six pieces on request, and subtle crash bugs still slip past tests
  - Ordering is where hand-rolled code breaks: crashing between a side effect and its status write, or setting the alarm before saving the row
  - Proving it works means testing a crash between every pair of steps

→ What if the shape of the code gave you all of that? Start with a Workflow.
-->
