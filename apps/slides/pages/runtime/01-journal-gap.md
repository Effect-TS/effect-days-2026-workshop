```yaml
clicks: 2
class: code
```

<div class="eyebrow">The gap</div>

# The journal died with the isolate

<Rt01v1Strips :step="$clicks" />

<!--
- Same two-strip layout as Lecture 4's durable sleep slide, now drawn the way Exercise 3 actually ran
  - Lecture 4 drew `TimeLimit` on the storage shelf because a persisted engine puts it there
  - Exercise 3 ran on `WorkflowEngine.layerMemory`, so both `journal: ActivatePoll` and the `TimeLimit` clock sit inside the `process` strip
  - `activate` still writes `Poll 42` as `active` into SQLite's `polls` table, so storage holds the Poll and nothing else
- [click] The red `evicted` line cuts the `process` strip, `layerMemory` fades out, and the next isolate shows `TimedPoll.poll(executionId) → None`
  - `pnpm timed-poll --new-poll --evict` hits `POST /api/dev/evict`, which calls `state.abort()` halfway through the 10-second timer
  - Dropping the isolate wipes `layerMemory`'s journal and clock at the same time
  - Measured in the restart-test control: rebuild `WorkflowEngine.layerMemory` after a restart and `TimedPoll.poll(executionId)` returns `None`
  - Nothing fires at 10 seconds because the clock that would fire no longer exists
- [click] The storage shelf lights up with `no journal rows · no TimeLimit clock` and the red `run lost` badge
  - Only the `polls` row for Poll 42 survived, still `active`
  - That is the room's Exercise 3 Discussion card 04 result: `started > closed + failed`, and the Poll stays `active` on the Dashboard
  - Ask the room: where should the journal live instead? Pause a beat. The answer already sits inside the Durable Object, its own SQLite database
  - The wake-up slide brings these two strips back with `TimeLimit` moved down to the storage shelf

→ The workflow code was fine. Swap the engine, not the workflow.
-->
