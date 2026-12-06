```yaml
clicks: 6
class: code
```

<div class="eyebrow">Why v1 breaks</div>

# Progress lives in memory

<Dur02v3RestartRun :step="$clicks" />

<!--
- Point at instance 1: one `Effect.gen` running on one fiber inside the Durable Object
  - Real line numbers from Exercise 2's `PollTimer.ts` (`steps`, trimmed)
  - Marker is on line 79, activating Poll 42 (line 77 already counted `started`)
- [click] Marker moves to line 80: sleeping with 6 seconds left on the 10-second limit
  - That position lives only in the fiber; SQLite has no record that a run is mid-sleep
- [click] Eviction via `state.abort()` (same effect as a Cloudflare deploy or object move)
  - The fiber and its timer vanish with the instance
  - Code is still deployed, and Poll 42 stays in SQLite with status `active`
- [click] Next request builds instance 2
  - Same code, no fiber, nothing calls `run` on boot
  - Poll 42 stays active on the Dashboard; that is the vanished run
- [click] Restarting manually starts over at line 77
  - `started` counts a second time for the same Poll
  - Poll 42 in `polls` outlived instance 1 and is still `active`
- [click] Line 79 activates the Poll again
  - Instance 2 has no idea instance 1 already ran this line
  - Harmless by luck: `activatePoll` sees `status === "active"` and returns early without writing or firing events (`polls_one_active` enforces one active Poll)
  - Luck runs out elsewhere: line 77 double-counted, and `deliver` has the same blind spot because the retry counter lives in the fiber
- [click] Line 80 sleeps the full 10 seconds again, losing the 4 seconds already spent (6 seconds were left)
  - Point at the `polls` table: the ghost `steps finished` column is empty because progress was never stored
  - With that record outside the process, instance 2 could resume at line 80 with 6 seconds left
  - Ask the room: what would it take to build that record by hand?

→ Building that record by hand takes a lot of code. That's why prototypes skip it.
-->
