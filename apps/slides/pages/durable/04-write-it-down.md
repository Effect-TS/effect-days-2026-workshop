```yaml
clicks: 7
class: code
```

<div class="eyebrow">Inside the engine</div>

# Write it down, then replay

<Dur04v1Journal :step="$clicks" />

<!--
- Durable execution runs the workflow function again from the top and skips steps already in the journal
  - Left: the Timed Poll's five steps; the cursor tracks where the function is
  - Right: the journal, stored outside the process
  - Note if asked: the timestamps, `18 ms`, and `{ total: 23 }` are illustrative; the 10-second wait matches Exercises 2 and 3
- [click] `run 1` executes `activate` (`ran · 18 ms`) and writes `ActivatePoll` to the journal
  - The engine writes an Activity's row only after the step finishes, never before
- [click] `wait 10 s` writes `TimeLimit` with its wake-up time (`wake at 14:00:10`) and enters `sleeping`
  - The wake-up timestamp lives in storage, outside the fiber
- [click] Eviction hits at `14:00:05`, halfway through the 10-second wait
  - Header turns red (`evicted · fiber gone`) and the cursor vanishes, just like Exercise 2's mid-wait crash
  - Both journal rows on the right stay intact in storage
- [click] `run 2 · replay from the top` calls the exact same function from step 1
  - `activate` reads `ActivatePoll` from the journal (`from journal · 0 ms`) and gets the recorded result without calling `WorkshopRoom`
- [click] Cursor moves to `wait 10 s` and reads `TimeLimit` from the journal
  - Sees `wake at 14:00:10` and sleeps only the remaining `5 s left` instead of starting a fresh 10-second wait
  - Note if asked: this simplifies the wait to show replay. In `effect/workflow` with `inMemoryThreshold: 0`, `DurableClock.sleep` suspends after scheduling `TimeLimit` and normally replays only when the clock fires at `14:00:10`, covered on the A sleep that outlives the process slide. Even an early replay keeps the original `14:00:10` wake-up time and suspends again instead of sleeping in a fiber
- [click] The timer wakes at `14:00:10`, and `close`, `snapshot`, and `deliver` run in sequence
  - None of those three have journal rows yet, so each executes once and writes its row (`ClosePoll`, `SnapshotResults`, `DeliverResults`)
- [click] Pills appear on every journal row, mapping each one to an `effect/workflow` API piece
  - `ActivatePoll`, `ClosePoll`, `SnapshotResults`, and `DeliverResults` are `Activity` steps
  - `TimeLimit` is a `DurableClock`
  - Ground rule: the workflow body must make the same decisions on every replay, so anything reading the clock, randomness, or the network belongs in a recorded step

→ Four of those rows are Activities. Which lines go inside an Activity, and which stay in the body?
-->
