```yaml
clicks: 2
class: code
```

<div class="eyebrow">The API</div>

# Activities are the steps that touch things

<Dur06v1BeforeAfter :step="$clicks" />

<!--
- An `Activity` is the unit the engine journals; anything that touches the outside world goes in one
  - Left panel starts with Exercise 1's trimmed `PollTimer.run` in `PollTimer.ts`
  - Right panel stays blank until the next click
- [click] Left lines spread out beside their rewrites, green dots mark the four world-touching lines, and arrows point into four `Activity.make` boxes in `TimedPoll.ts`
  - `TimedPoll.toLayer` wraps all three `WorkshopRoom` SQLite calls and `sink.deliver` as `ActivatePoll`, `ClosePoll`, `SnapshotResults`, and `DeliverResults`
  - Each `Activity.make` takes a stable `name`, `execute`, and optional `success` and `error` schemas. `success` defaults to `Schema.Void` and `error` defaults to `Schema.Never`
  - `ActivatePoll` and `ClosePoll` wrap `room.activatePoll` and `room.closePoll` in `Effect.asVoid` because both return `Poll` and those activities declare no `success` schema
  - `SnapshotResults` declares `success: ResultsSnapshot` so replay hands back the stored snapshot without querying SQLite
  - Note if asked why `inMemoryThreshold: 0`, `Activity.idempotencyKey`, and metrics are missing here: this slide isolates the Activity split. The next two slides add the threshold and key, and the Exercise 3 solution in `apps/workshop/src/server/TimedPoll.ts` also keeps Exercise 2's metrics
- Control flow stays outside the boxes in the workflow body
  - `DurableClock.sleep`, `Activity.retry` with `Schedule.exponential("1 second")` and `times: 3`, and `return snapshot` sit directly in the body
  - Likely question: "Why `Activity.retry` instead of `Effect.retry`?" With a `schedule`, `Activity.retry` sleeps via `DurableClock.sleep`, records each attempt timestamp in an `Activity.retry/<name>/<attempt>` activity, and updates `CurrentAttempt` across replays. Piped straight onto a bare `Activity`, it reuses the activity's `name`
  - Anything reading `Clock`, `Random`, or `HttpClient` goes inside an Activity so replay sees the same value. You can enforce that rule with a custom lint rule like Lecture 1's guardrails
  - Ask the room: `Clock.currentTimeMillis`, `if (results.total === 0)`, `HttpClient.post`, `Random.next`. Which ones go in an Activity?
  - Answer: only the `if` stays in the body, since it branches on a recorded snapshot. The other three read the world or vary on replay, so they go in Activities
- [click] Arrow and `ClosePoll` box turn amber with the `may run twice` chip
  - The engine journals an Activity only after it finishes, never before
  - If eviction kills the isolate mid-`ClosePoll`, the journal has no row, so replay runs `ClosePoll` again
  - Every Activity has to tolerate a rerun. `WorkshopRoom.closePoll` checks `poll.status !== "active"` inside its transaction and returns early as a no-op; `WorkshopRoom.activatePoll` does the same when `poll.status === "active"`
  - Likely question: "What if `DeliverResults` crashes or times out mid-call?" Same rerun risk, and a local no-op will not stop an HTTP duplicate. Slide 8 solves that with an idempotency key

→ One line in the body is neither plain control flow nor an Activity: the sleep. How does a wait outlive the process?
-->
