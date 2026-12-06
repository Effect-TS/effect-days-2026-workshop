```yaml
clicks: 7
class: code
```

<div class="eyebrow">Inside the engine</div>

# Write it down, then replay

<Dur04v1Journal :step="$clicks" />

<!--
- Durable execution runs the workflow function again and skips steps already in the journal
  - Left: the Timed Poll's five steps; cursor tracks where the function is
  - Right: the journal, stored outside the process
  - Flag: timestamps, `18 ms`, and `{ total: 23 }` are illustrative; the 10-second wait matches Exercises 2 and 3
- [click] Run 1 executes `activate` and writes its result to the journal
  - The row is written after the step finishes, never before
- [click] The wait writes its wake-up time (`14:00:10`), then sleeps
  - The wake-up timestamp lives in storage, outside the fiber
- [click] Eviction hits 5 seconds into the 10-second wait
  - Same kind of mid-wait crash as Exercise 2
  - The fiber and cursor vanish; the two journal rows stay intact
- [click] Run 2 calls the same function from the top
  - `activate` finds its journal row and returns the recorded result in `0 ms` without calling `WorkshopRoom`
- [click] The wait reads its recorded wake-up time
  - Sleeps only the remaining 5 seconds instead of starting a fresh 10 seconds
- [click] The timer fires at `14:00:10` and the run finishes
  - `close`, `snapshot`, and `deliver` have no rows yet, so each runs once and writes its row
- [click] Every journal row maps to an API piece
  - `ActivatePoll`, `ClosePoll`, `SnapshotResults`, and `DeliverResults` are `Activity` steps
  - `TimeLimit` is a `DurableClock`
  - Ground rule: anything reading the clock, randomness, or the network belongs in a recorded step so replays make the same decisions

→ Four of those rows are Activities. Which lines go inside an Activity, and which stay in the body?
-->
