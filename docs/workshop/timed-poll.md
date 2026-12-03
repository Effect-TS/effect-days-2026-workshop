# The Timed Poll: the afternoon's multi-step service

The service that runs through Exercises 1 to 4 of the [afternoon session](./afternoon-session.md). Status: agreed direction, not built yet.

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

**Provided on a starter branch:**

- The interface and the `ResultsDeliveryFailed` error.
- A `ResultsSink` test layer that records each delivery in a `Ref` and can be set to fail the first N calls.
- One failing test as the target.

**Built by participants with their agent:**

- The `PollTimer` live layer, on `WorkshopRoom` and `ResultsSink`, with a retry `Schedule` on delivery.
- Tests through `TestApp` and `TestClock`:
  - The Poll is still active just before the time limit and closed just after it.
  - The sink receives the final snapshot.
  - A missing Poll fails with `PollNotFound`.
  - A sink that fails once still gets exactly one delivery. This passes in v1 and breaks in Exercise 2.
- A clean `pnpm check`, which puts the guardrails from Lecture 1 to work.

**Stretch goals:**

- A Facilitator endpoint, `startTimedPoll`, in the domain `Api`.
- A real webhook `ResultsSink` built on `HttpClient`.

## Open questions

- [ ] **The sink:** a generic webhook (simplest) or a Slack or Discord post (more fun to watch live).
- [ ] **Who runs the timer:** in v1, `run` could fork the wait into the Durable Object's scope, as `LiveStreams` does with `schedule`. That makes the eviction flaw real, but needs a small change in `WorkshopObject`, which the starter branch could include.
- [ ] **The starting point:** a `TODO` stub of the live layer, to keep the build inside 15 minutes, or only the interface.
- [ ] **Timing:** run the exercise with an agent against the reference solution to check it fits in 15 minutes.
