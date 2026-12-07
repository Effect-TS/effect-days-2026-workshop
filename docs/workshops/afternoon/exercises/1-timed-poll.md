# Exercise 1: Build the Timed Poll

## What you'll build

You'll implement and test two pieces: `PollTimer`, a multi-step service that runs a Poll on a timer, and `ResultsSink.layerLogger`, a sink that logs the final results. When a Facilitator starts a Poll with a time limit, `PollTimer.run` walks through five steps:

1. Activate the Poll (`WorkshopRoom.activatePoll`).
2. Wait for the time limit.
3. Close the Poll (`WorkshopRoom.closePoll`).
4. Snapshot the final results (`WorkshopRoom.getResults`).
5. Deliver the snapshot to `ResultsSink`, retrying on failure.

You have 20 minutes. Spend 10 minutes building with your coding agent, 5 minutes comparing with the people next to you, and the last 5 minutes discussing as a room. Point your coding agent at `AGENTS.md` and this handout, then use the checks below to steer it.

## Before you start

Switch to the starter branch, install dependencies, and run the checks from the repo root:

```bash
git switch exercise/1-timed-poll
pnpm install
pnpm check
pnpm --filter @workshop/app test PollTimer
```

`pnpm install` ends with `Packages awaiting approval: @slidev/cli skills` and a suggestion to run `pnpm approve`. You can ignore it, since nothing in the exercises needs those build scripts.

The starter branch is broken on purpose because `apps/workshop/test/PollTimer.test.ts` imports `PollTimer.layer`, which does not exist yet. `pnpm check` runs `pnpm fmt`, `pnpm lint`, and `pnpm typecheck` in order, so it stops at the lint failure. If `pnpm check` ever stops at formatting with `Found 1 not formatted file`, run `pnpm fmt:fix`. Here is what each check reports on a clean starter checkout:

| Command                                      | Expected result on `exercise/1-timed-poll`                                                                                                                            |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm typecheck`                             | Fails with one error in `PollTimer.test.ts`: property `layer` does not exist on the `PollTimer.ts` module                                                             |
| `pnpm lint`                                  | Fails with two errors in `PollTimer.test.ts`, both from the same missing export: `"layer" not found in imported namespace` first, then `any-unknown-in-error-context` |
| `pnpm --filter @workshop/app test PollTimer` | `Tests  1 failed \| 5 todo (6)`, with `TypeError: Cannot read properties of undefined (reading 'pipe')` logged from the missing layer                                 |
| `pnpm test`                                  | `@workshop/app` reports `1 failed \| 261 passed \| 5 todo (267)`, and pnpm stops there without running the other packages                                             |

## What's already there

| File                                         | What it gives you                                                                                                                                                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/workshop/src/server/PollTimer.ts`      | `PollTimerShape` and the `PollTimer` service tag, with a comment describing `layer`. No layer yet.                                                                                                                 |
| `apps/workshop/src/server/ResultsSink.ts`    | `ResultsDeliveryFailed`, `ResultsSinkShape`, and the `ResultsSink` service tag, with comments for `layerLogger` and the bonus `layerWebHook` design questions.                                                     |
| `apps/workshop/test/RecordingResultsSink.ts` | `DeliveredResults`, a `Ref` storing accepted snapshots in delivery order, and `RecordingResultsSink({ failFirst })`, a test `ResultsSink` that fails the first `failFirst` calls.                                  |
| `apps/workshop/test/PollTimer.test.ts`       | `TestLayer`, which wires the real `PollTimer.layer` and `WorkshopRoomLayer` over in-memory SQLite with `RecordingResultsSink` and fixed `WorkshopConfig`, plus `addPoll`, one real test, and five `it.todo` tests. |

## Steps

Work through steps 1 to 3 in order. Step 1 is the minimum target. Step 4 is a design-only bonus.

### Step 1: Implement `PollTimer.layer`

**Goal.** Export `layer` from `apps/workshop/src/server/PollTimer.ts`. Resolve `WorkshopRoom` and `ResultsSink` once in the layer constructor so `run` needs no services (`R = never`). Inside `run`, activate the Poll, sleep for `input.duration`, close the Poll, read the results snapshot, deliver it to the sink with retries on failure, and return the snapshot. Wrap `run` in `Effect.fn("PollTimer.run")` so every run creates a span.

**File.** `apps/workshop/src/server/PollTimer.ts`

**Done when.** `pnpm check` passes and `pnpm --filter @workshop/app test PollTimer` reports `1 passed | 5 todo (6)`. The starter test checks that the Poll closes on time and that the sink received exactly one delivery.

**Hints.**

1. Look at `make` and `Layer.effect` in `apps/workshop/src/server/PresenterTokens.ts`, or read `apps/workshop/src/server/RoomChanges.ts`. Both show how this codebase yields dependencies once in a layer constructor and closes over them in service methods.
2. `Effect.sleep(input.duration)` accepts `Duration.Input` directly and reads `TestClock` under `it.effect`.
3. Retry `sink.deliver(snapshot)` with `Effect.retry` and a bounded `Schedule`:

   ```ts
   sink.deliver(snapshot).pipe(
     Effect.retry({ schedule: Schedule.exponential("1 second"), times: 3 })
   )
   ```

   Three retries is high enough that a sink failing twice still succeeds, yet bounded so a sink that never recovers fails with `ResultsDeliveryFailed`.
4. Wrap `run` with `Effect.fn("PollTimer.run")` so each run gets its own span. If you define `run` as a separate `const`, annotate its parameter, or lint fails with `effect-fn-implicit-any`. Inlined inside `PollTimer.of({ run: ... })`, the parameter type comes from `PollTimerShape`:

   ```ts
   const run = Effect.fn("PollTimer.run")(function*(input: {
     readonly pollId: PollId
     readonly duration: Duration.Input
   }) {
     yield* Effect.annotateCurrentSpan(Telemetry.Attr.pollId, input.pollId)
     // ...
   })
   ```

   The `annotateCurrentSpan` line puts the Poll id on the span, using `Telemetry.Attr.pollId` from `apps/workshop/src/server/Telemetry.ts`. If you write `run` as a function that only returns `Effect.gen(...)`, lint reports `effect-fn-opportunity` and suggests `Effect.fnUntraced`. Use `Effect.fn("PollTimer.run")` anyway: `fnUntraced` creates no span, and no test or check notices it missing.

### Step 2: Add `ResultsSink.layerLogger`

**Goal.** Export `layerLogger` with type `Layer.Layer<ResultsSink>` from `apps/workshop/src/server/ResultsSink.ts`. Its `deliver` method makes no network calls. Instead, it logs one line with `Effect.log` containing the Poll's id, its question, the count for each option in `snapshot.options`, and `snapshot.total`. It cannot fail, so it never returns `ResultsDeliveryFailed`. Wrap `deliver` in `Effect.fn("ResultsSink.deliver")`.

**File.** `apps/workshop/src/server/ResultsSink.ts`

**Done when.** `pnpm check` passes, `layerLogger` has type `Layer.Layer<ResultsSink>`, and `deliver` logs through `Effect.log`. No test uses `layerLogger`, so check the last two by reading the code or comparing with your neighbours.

**Hints.**

1. Because `layerLogger` needs no other services and has no setup effect, `Layer.succeed(ResultsSink, ResultsSink.of({ ... }))` is enough. `StandInIdentityLayer` in `apps/workshop/src/server/FacilitatorIdentity.ts` uses the same pattern.
2. Use `Effect.log` instead of `console.log` so the line goes to whichever Loggers are configured. That sends it to the console by default, and to local telemetry under `pnpm dev`.
3. Check `ResultsSnapshot` and `OptionResult` in `packages/domain/src/Polling.ts`. Because `option.count` is optional, defined with `Schema.optionalKey(Schema.Int)`, handle `undefined` when formatting counts.
4. `Effect.log` has error type `never`, so it satisfies `Effect.Effect<void, ResultsDeliveryFailed>` without extra error handling.

### Step 3: Write the five `it.todo` tests

**Goal.** Replace the five `it.todo` placeholders in `apps/workshop/test/PollTimer.test.ts` with `it.effect` tests covering five cases:

1. The sink receives the final results when the Poll closes.
2. The sink receives nothing before the time limit passes.
3. A missing Poll fails with `PollNotFound`.
4. `PollTimer` retries a sink that fails twice, and the sink gets exactly one delivery.
5. A sink that never recovers fails with `ResultsDeliveryFailed`.

**File.** `apps/workshop/test/PollTimer.test.ts`

**Done when.** `pnpm check` passes and `pnpm --filter @workshop/app test PollTimer` reports `Tests  6 passed (6)`.

**Hints.**

1. Under `it.effect`, `Effect.sleep` waits on `TestClock`, which only moves when you call `TestClock.adjust`. Fork `timer.run(...)` with `Effect.forkChild` before calling `TestClock.adjust`, then wait for the result with `Fiber.join`. If you yield `timer.run(...)` directly, the test fiber sleeps forever and Vitest times out.
2. The starter test already imports `DeliveredResults` from `./RecordingResultsSink.ts` and reads it with `Ref.get`. Do the same to inspect deliveries. Pass `{ failFirst: 2 }` or a large count to `TestLayer(...)` to test retries and permanent failure.
3. In the retry tests, `TestClock.adjust` must advance past both the Poll duration and the retry backoff schedule.
4. To assert on typed errors like `PollNotFound` and `ResultsDeliveryFailed`, flip the effect with `Effect.flip` and inspect `error._tag`. Build a missing id with `PollId.make(...)` from `@workshop/domain`. `apps/workshop/test/Joining.test.ts` has examples of `Effect.flip` and `TestClock.adjust`.

### Step 4 (bonus, design only): Design `ResultsSink.layerWebHook`

**Goal.** No code required. Work through the four design questions at the bottom of `apps/workshop/src/server/ResultsSink.ts` for a `ResultsSink` that POSTs results to a webhook:

1. Slack, Discord, and a generic URL each want a different payload. Would you put a `WebHook` service behind the sink with one layer per target, or choose another architecture?
2. Where do the URL and any secret come from, and what happens when they are missing?
3. Which HTTP failures become `ResultsDeliveryFailed`, and which are worth retrying?
4. How would you test it without a network?

**File.** `apps/workshop/src/server/ResultsSink.ts`

**Done when.** You can walk through your answers to those four questions during the discussion.

**Hints.**

1. Look at `apps/workshop/src/server/WorkshopConfig.ts` to see how the app loads secrets with `Config.Redacted`.
2. Look at `collectorAccepts` in `apps/workshop/src/server/Worker.ts` to see how the server uses `HttpClient.HttpClient` and `HttpClient.filterStatusOk` from `effect/http`, and at `apps/workshop/src/server/FacilitatorIdentity.ts` to see how it provides `FetchHttpClient.layer`.
3. Separate permanent client errors like `400` or `401` from transient failures like `5xx` or timeouts when deciding what should trigger `PollTimer`'s retry loop.
4. Look at how `PollTimer.test.ts` swaps only `ResultsSink` while keeping `WorkshopRoom` real. Decide which layer plays that same role below a webhook sink.

## If you're stuck

The reference solution lives on `exercise/1-timed-poll-solution`, one commit on top of `exercise/1-timed-poll`. Inspect the diff without leaving your branch. The solution branch only exists as `origin/...` until you check it out, so name it that way:

```bash
git diff exercise/1-timed-poll origin/exercise/1-timed-poll-solution
```

## Discussion questions

1. **The contract.** Where did you resolve `WorkshopRoom` and `ResultsSink`? What is the `R` of `run` now?
2. **The seams.** What did your tests fake, and what did they keep real? Would a mocked `WorkshopRoom` have caught more?
3. **Time.** Why does the test fork `PollTimer.run` before moving `TestClock`? What happens if it doesn't?
4. **Bonus.** What did you put behind `layerWebHook`? Where does Slack differ from a plain URL?

Hold one more question for Exercise 2. In the test, a sink that failed twice still received the results exactly once. Would a real webhook?

## Stretch goals

- Add a Facilitator endpoint, `startTimedPoll`, in the domain `Api` (`packages/domain/src/Api.ts` and the server handlers in `apps/workshop/src/server/`).
- Build your `layerWebHook` design from Step 4 on `HttpClient`.
