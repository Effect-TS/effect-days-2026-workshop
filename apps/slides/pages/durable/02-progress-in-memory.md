```yaml
clicks: 6
class: code
```

<div class="eyebrow">Why v1 breaks</div>

# Progress lives in memory

<Dur02v3RestartRun :step="$clicks" />

<!--
- One fiber in the Durable Object holds the run's position
  - Left box is `Durable Object · instance 1` running `PollTimer.ts` (`steps`, trimmed from Exercise 2)
  - Marker sits on line 79 activating Poll 42; line 77 already ticked off `timedPollsStarted`
  - At the bottom, SQLite holds Poll 42 in the `polls` table with status `active`
- [click] Marker moves to line 80: sleeping with `6 s left` on the 10-second timer
  - That position lives only in the fiber's memory; SQLite has no record that a run is mid-sleep
- [click] Eviction hits (`state.abort()`): instance 1 turns red and the fiber marker vanishes
  - Same effect as a Cloudflare deploy or Durable Object move
  - The code is `still deployed`, and Poll 42 stays in SQLite with status `active`
- [click] Next request builds `instance 2` on the right, and `active` turns red in SQLite
  - Same `PollTimer.ts` code, fresh isolate, no fiber, and nothing calls `run` on boot
  - Poll 42 stays stuck `active` on the Dashboard; that is the vanished run
- [click] Starting the Poll again drops an amber marker at line 77
  - Instance 2 starts from the top and counts `timedPollsStarted` a second time for the same Poll
- [click] Marker moves to line 79 and activates Poll 42 again
  - Instance 2 has no idea instance 1 already ran this line
  - Safe only by luck: `WorkshopRoom.activatePoll` sees `poll.status === "active"` and returns early without writing or firing events (the `polls_one_active` unique index enforces one active Poll)
  - Luck runs out elsewhere: line 77 double-counted, and `deliver` has the same blind spot because the retry loop lives in the fiber and cannot tell attempt 1 already reached the receiver
- [click] Marker moves to line 80 with `10 s left`, and the ghost `steps finished` column appears in SQLite
  - Instance 2 sleeps the full 10 seconds again, losing the 4 seconds already spent
  - The `steps finished` column is empty because progress was never written outside the process
  - With that record in storage, instance 2 could skip finished steps and sleep only the remaining 6 seconds
  - Ask the room: what would it take to build that record by hand?

→ Building that record by hand takes a lot of code. That's why prototypes skip it.
-->
