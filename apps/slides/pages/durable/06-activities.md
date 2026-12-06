```yaml
clicks: 2
class: code
```

<div class="eyebrow">The API</div>

# Activities are the steps that touch things

<Dur06v1BeforeAfter :step="$clicks" />

<!--
- An `Activity` is the unit the engine journals
  - Left: Exercise 1's `PollTimer.run` body (trimmed)
- [click] Every line that touches the outside world moves into `Activity.make`
  - Right: `TimedPoll.toLayer` wraps all three `WorkshopRoom` calls and `sink.deliver`
  - Each `Activity.make` takes a `name`, `success` and `error` schemas, and `execute`
  - `ActivatePoll` and `ClosePoll` wrap calls in `Effect.asVoid` to match the default `Schema.Void` success schema
  - `SnapshotResults` stores `ResultsSnapshot`, so replay hands the snapshot back without hitting SQLite
- Control flow stays outside the boxes in the workflow body
  - `DurableClock.sleep`, `Activity.retry` (using the same `Schedule.exponential("1 second")`), and `return snapshot`
  - Anything reading `Clock`, `Random`, or `HttpClient` goes inside an Activity; this maps cleanly to a lint rule like Lecture 1
  - Ask the room: `Clock.currentTimeMillis`, `if (results.total === 0)`, `HttpClient.post`, `Random.next`. Which go in an Activity?
  - Answer: only the `if` stays in the body; the other three read the world
- [click] Point at amber `ClosePoll`: only finished Activities get journaled
  - An eviction mid-`ClosePoll` leaves no row, so replay runs `ClosePoll` again
  - Every Activity has to tolerate a rerun; `WorkshopRoom.closePoll` already checks `poll.status !== "active"` and returns early as a no-op
  - `DeliverResults` faces the same rerun risk, where a local no-op isn't enough (slide 8)

→ One step in the body isn't an Activity: the sleep. How does a wait outlive the process?
-->
