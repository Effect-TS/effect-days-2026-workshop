```yaml
clicks: 2
class: code
```

<div class="eyebrow">The gap</div>

# The journal died with the isolate

<Rt01v1Strips :step="$clicks" />

<!--
- These are Lecture 4's slide 7 strips, drawn the way Exercise 3 actually ran
  - Slide 7 put the `TimeLimit` token on the storage shelf. That's where a persisted engine keeps it
  - Exercise 3 runs on `WorkflowEngine.layerMemory`, so the token sits on the process strip
  - The journal is there too: the `ActivatePoll` result lives in the isolate
  - `activate` still writes the `polls` row, so storage has the Poll
- [click] `pnpm timed-poll --new-poll --evict` calls `state.abort()`
  - The cut drops the isolate, and the journal and the clock go with it
  - Measured in the spike: rebuild a `layerMemory` engine after a restart and `TimedPoll.poll(executionId)` returns `None`
  - Nothing fires at 10 seconds, because the clock that would fire is gone
- [click] Look at the shelf
  - The only row is Poll 42, still `active`. No journal, no clock, nothing delivered
  - That's the room's card 04 result: `started > closed + failed`, and the Poll stays active
  - Ask the room: where should the journal live? The answer is already in the object, its SQLite
  - Slide 4 brings these strips back with the token moved down to the shelf

→ The workflow code was fine. Swap the engine, not the workflow.
-->
