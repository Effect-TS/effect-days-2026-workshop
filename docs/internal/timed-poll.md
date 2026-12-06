# The Timed Poll: the afternoon's multi-step service

This service runs through Exercises 1 to 4 of the [afternoon session](../workshops/afternoon/README.md). All four exercises are built, with starter and solution branches from `exercise/1-timed-poll` through `exercise/4-cluster-solution` listed in [branches.md](../workshops/afternoon/branches.md).

A Facilitator starts a Poll with a time limit, and the service runs every step that follows:

1. **Activate** the Poll with `WorkshopRoom.activatePoll`.
2. **Wait** for the time limit.
3. **Close** the Poll with `WorkshopRoom.closePoll`.
4. **Snapshot** the final results with `WorkshopRoom.getResults`.
5. **Deliver** the snapshot to an external results sink, retrying on failure.

## Why this service

- **It fits the domain.** Participants have just voted in Polls in this app, and `WorkshopRoom` already implements steps 1, 3, and 4. That leaves exercise time for new code.
- **`TestClock` matters for real.** A test steps past a 60-second time limit in under a second, which gives Exercise 1 the sub-second feedback loop it promises.
- **The flaw shows up in a trace.** In Exercise 2, the service runs inside the `WorkshopObject` Durable Object. A plain `Effect.sleep` there does not survive eviction, and retrying step 5 can deliver the results twice. A trace makes both failures visible, so the cliffhanger before the break has something concrete to point at.
- **It leads into Exercises 3 and 4.** The steps become `Activity`s, the wait becomes `DurableClock.sleep` from `effect/workflow`, and delivery gets an idempotency key. The service interface stays the same, so swapping in Effect Cluster in Exercise 4 requires no changes to the workflow's logic.

## Interface

This is the contract shipped in `apps/workshop/src/server/PollTimer.ts` and `apps/workshop/src/server/ResultsSink.ts` on `exercise/1-timed-poll` and `exercise/2-telemetry`:

```ts
export interface PollTimerShape {
  readonly run: (input: {
    readonly pollId: PollId
    readonly duration: Duration.Input
  }) => Effect.Effect<
    ResultsSnapshot,
    PollNotFound | ResultsDeliveryFailed
  >
}

export class PollTimer extends Context.Service<
  PollTimer,
  PollTimerShape
>()("workshop/PollTimer") {}

export class ResultsDeliveryFailed extends Schema.TaggedError<
  ResultsDeliveryFailed,
  { readonly brand: unique symbol }
>()("ResultsDeliveryFailed", {
  pollId: Schema.Int,
  cause: Schema.Defect()
}) {}

export interface ResultsSinkShape {
  readonly deliver: (
    snapshot: ResultsSnapshot
  ) => Effect.Effect<void, ResultsDeliveryFailed>
}

export class ResultsSink extends Context.Service<
  ResultsSink,
  ResultsSinkShape
>()("workshop/ResultsSink") {}
```

On `exercise/3-workflow` and later branches, `ResultsSinkShape.deliver` adds an optional `options?: DeliverOptions` parameter, where `DeliverOptions` is `{ readonly idempotencyKey: string }`. `PollTimerShape` stays unchanged across all four exercises.

## Exercise 1: build and test the service (20m)

The starter lives on `exercise/1-timed-poll`, and the reference solution sits one commit on top of it on `exercise/1-timed-poll-solution`. See [branches.md](../workshops/afternoon/branches.md) for what each branch should pass and fail, and how to update them.

The starter branch contains four files:

- `apps/workshop/src/server/PollTimer.ts` defines `PollTimerShape` and the `PollTimer` service with no layer, plus a comment saying what the layer should do.
- `apps/workshop/src/server/ResultsSink.ts` defines `ResultsDeliveryFailed`, `ResultsSinkShape`, and the `ResultsSink` service, with a comment asking for `layerLogger`.
- `apps/workshop/test/RecordingResultsSink.ts` provides a test `ResultsSink` that records each delivery in `DeliveredResults` and can fail the first N calls.
- `apps/workshop/test/PollTimer.test.ts` has one real test checking that the Poll is still active at 59 seconds and closed at 60, plus five `it.todo` tests.

Because the test imports `PollTimer.layer` before it exists, both the test and `pnpm check` fail on the starter branch. Lint reports two errors in `PollTimer.test.ts` from that missing export, `"layer" not found in imported namespace` first and then `any-unknown-in-error-context`, and typecheck reports that property `layer` does not exist on the `PollTimer.ts` module.

Participants work through these steps in order:

1. Implement `layer` in `PollTimer.ts`. Resolve `WorkshopRoom` and `ResultsSink` in the layer constructor, then have `run` activate, sleep, close, take the results, and deliver them with a retry. This step is done when `pnpm check` and the PollTimer test pass.
2. Add `layerLogger`, a `ResultsSink` that sends nothing anywhere and never fails. Its `deliver` logs one line with the Poll's id, its question, the count for each option, and the total. Because it uses `Effect.log`, the line goes to whichever Loggers are configured, which is the console by default and local telemetry under `pnpm dev`.
3. Write the five `it.todo` tests:
   - The sink receives the final results when the Poll closes.
   - Nothing is delivered before the time limit.
   - A missing Poll fails with `PollNotFound`.
   - A sink that fails twice still gets exactly one delivery. This passes in v1 and breaks in Exercise 2.
   - A sink that never recovers fails with `ResultsDeliveryFailed`.
4. As a design-only bonus, think through how you would build `layerWebHook`, a sink that POSTs the results to a webhook. Slack, Discord, and a generic URL each want a different payload, so would a `WebHook` service sit behind the sink with one layer per target, or something else? Where do the URL and secret come from, which HTTP failures become `ResultsDeliveryFailed`, and how would you test it without a network? The same questions appear in a comment at the end of `ResultsSink.ts`.

Stretch goals:

- Add a Facilitator endpoint, `startTimedPoll`, to the domain `Api`.
- Build the `layerWebHook` design from step 4 on `HttpClient`.

## Decisions

- **Who runs the timer.** The Durable Object runs `run` with `state.waitUntil`, matching how `LiveUpdates` uses `schedule`, and the Exercise 2 starter adds it to `WorkshopObject`. A bare `Effect.forkDetach` loses the timer's telemetry, and putting `state.abort()` behind a dev-only route makes the eviction flaw real. See [lectures/3-telemetry.md](./lectures/3-telemetry.md#decisions) for the evidence.
- **The starting point.** Ship only the interfaces with comments saying what to build, so the missing layer breaks typecheck.
