# The Timed Poll: the afternoon's multi-step service

The service that runs through Exercises 1 to 4 of the [afternoon session](./README.md). Status: Exercise 1 is built on `exercise/1-timed-poll`.

A Facilitator starts a Poll with a time limit, and the service runs every step that follows:

1. **Activate** the Poll (`WorkshopRoom.activatePoll`).
2. **Wait** for the time limit.
3. **Close** the Poll (`WorkshopRoom.closePoll`).
4. **Snapshot** the final results (`WorkshopRoom.getResults`).
5. **Deliver** the snapshot to an external results sink, retrying on failure.

## Why this service

- **It fits the domain.** Participants have just voted in Polls from this app, and steps 1, 3 and 4 already exist in `WorkshopRoom`. The exercise time goes to new code.
- **`TestClock` matters for real.** A test steps past a 60-second time limit in under a second: the sub-second feedback loop Exercise 1 promises.
- **The flaw shows up in a trace (Exercise 2).** The service runs inside the `WorkshopObject` Durable Object. A plain `Effect.sleep` there does not survive the object being evicted, and retrying step 5 can deliver the results twice. A trace shows both, which gives the cliffhanger before the break something concrete to point at.
- **It leads into Exercises 3 and 4.** The steps become `Activity`s, the wait becomes `DurableClock.sleep` (in `effect/workflow`), and delivery gets an idempotency key. The service interface stays the same, so swapping in Effect Cluster in Exercise 4 needs no changes to the workflow's logic.

## Interface

A sketch, settled when the starter branch is built:

```ts
interface PollTimerShape {
  readonly run: (input: {
    readonly pollId: PollId
    readonly duration: Duration.Input
  }) => Effect.Effect<
    ResultsSnapshot,
    PollNotFound | ResultsDeliveryFailed
  >
}

class PollTimer extends Context.Service<
  PollTimer,
  PollTimerShape
>()("workshop/PollTimer") {}

interface ResultsSinkShape {
  readonly deliver: (
    snapshot: ResultsSnapshot
  ) => Effect.Effect<void, ResultsDeliveryFailed>
}

class ResultsSink extends Context.Service<
  ResultsSink,
  ResultsSinkShape
>()("workshop/ResultsSink") {}
```

## Exercise 1: build and test the service (20m)

**Branches:** `exercise/1-timed-poll` is the starter. `exercise/1-timed-poll-solution` is the reference solution, one commit on top of it. [branches.md](./branches.md) lists what each should pass and fail, and how to update them.

**On the starter branch:**

- `src/server/PollTimer.ts`: `PollTimerShape` and the `PollTimer` service, with no layer. A comment says what the layer should do.
- `src/server/ResultsSink.ts`: `ResultsDeliveryFailed`, `ResultsSinkShape` and the `ResultsSink` service, with a comment asking for `layerLogger`.
- `test/RecordingResultsSink.ts`: a `ResultsSink` for tests that records each delivery in `DeliveredResults` and can fail the first N calls.
- `test/PollTimer.test.ts`: one real test (the Poll is still active at 59 seconds and closed at 60) and five `it.todo` tests.

The test uses `PollTimer.layer`, which doesn't exist yet, so `pnpm check` fails on the branch (lint reports `"layer" not found in imported namespace`, and typecheck that property `layer` does not exist) and the test fails.

**Participants, in order:**

1. Implement `layer` in `PollTimer.ts`: resolve `WorkshopRoom` and `ResultsSink` in the layer constructor, and have `run` activate, sleep, close, take the results and deliver them with a retry. Done when `pnpm check` and the PollTimer test pass.
2. Add `layerLogger`, a `ResultsSink` that sends nothing anywhere: `deliver` logs one line with the Poll's id and question, the count for each option and the total. It uses `Effect.log`, so the line goes to whichever Loggers are configured (the console by default, and local telemetry under `pnpm dev`), and it never fails.
3. Write the five `it.todo` tests:
   - The sink receives the final results when the Poll closes.
   - Nothing is delivered before the time limit.
   - A missing Poll fails with `PollNotFound`.
   - A sink that fails twice still gets exactly one delivery. This passes in v1 and breaks in Exercise 2.
   - A sink that never recovers fails with `ResultsDeliveryFailed`.
4. Bonus, design only: how would you build `layerWebHook`, a sink that POSTs the results to a webhook? Slack, Discord and a generic URL each want a different payload, so would a `WebHook` service sit behind the sink with one layer per target, or something else? Where do the URL and secret come from, which HTTP failures become `ResultsDeliveryFailed`, and how would you test it without a network? The questions are in a comment at the end of `ResultsSink.ts`.

**Stretch goals:**

- A Facilitator endpoint, `startTimedPoll`, in the domain `Api`.
- Build the `layerWebHook` design from step 4 on `HttpClient`.

## Open questions

- [ ] **The sink:** a generic webhook (simplest) or a Slack or Discord post (more fun to watch live).
- [x] **Who runs the timer:** the Durable Object runs `run` with `state.waitUntil`, as `LiveUpdates` does through `schedule`; the Exercise 2 starter adds it to `WorkshopObject`. A bare `Effect.forkDetach` would lose the timer's telemetry, and `state.abort()` behind a dev-only route makes the eviction flaw real. Evidence in [lectures/3-telemetry.md](./lectures/3-telemetry.md#decisions).
- [x] **The starting point:** only the interfaces, with comments saying what to build. The missing layer is what breaks typecheck.
- [ ] **Timing:** run the exercise with an agent against the reference solution to check it fits in the 10 minutes for building (then 5 to compare in small groups and 5 as a room).
