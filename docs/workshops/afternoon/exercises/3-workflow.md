# Exercise 3: Migrate the Timed Poll to a workflow

## What you'll do

You'll rewrite the Timed Poll as an `effect/workflow` Workflow running on `WorkflowEngine.layerMemory`. `PollTimer`'s interface stays the same, so none of its callers have to change. When you're done:

- The Exercise 1 and 2 `PollTimer` tests still pass with the same logic. Each test that moves the `TestClock` just adds `yield* suspended(...)` before its first `TestClock.adjust`, which the metric tests get from their shared `runToEnd` helper.
- Every retried webhook delivery carries the same `Idempotency-Key`, and the dev receiver stores the results once, so `received = closed`.
- The workflow engine's spans show each activity, the durable sleep, replay, and both delivery attempts in one trace.

This exercise gives the Timed Poll a workflow structure, though it won't survive a crash yet. `WorkflowEngine.layerMemory` keeps its journal and clocks in the isolate's memory, so `pnpm timed-poll --new-poll --evict` will still lose the run. Exercise 4 swaps in persisted storage without touching your workflow.

You have 20 minutes: 10 minutes to build with your coding agent, 5 minutes to compare with the people next to you, and the last 5 minutes to discuss as a room. Point your coding agent at `AGENTS.md`, `.repos/effect/packages/effect/src/workflow/`, and this handout, then use `pnpm check`, `pnpm test`, and `gcx` to steer it.

## Before you start

Commit or discard your Exercise 2 work first, or `git switch` may refuse to leave the branch. This starter already contains the Exercise 2 reference solution. Then switch and check what passes before making any changes:

```sh
git switch exercise/3-workflow
pnpm install
pnpm check
pnpm --filter @workshop/app test PollTimer TimedPoll
```

`exercise/3-workflow` sits on top of `exercise/2-telemetry-solution`. The test filter matches `TimedPolls.test.ts` too, so it runs three files. `PollTimer.test.ts` and `TimedPolls.test.ts` pass, while `TimedPoll.test.ts` gets skipped because it only has two `it.todo` placeholders. That gives 18 passed and 2 todo. The full `pnpm test` run passes with 284 passed and 2 todo in `@workshop/app`.

For Step 4, you need the same telemetry backend you used in Exercise 2:

- **Local Grafana stack, the default.** Docker or `DOCKER_BIN=podman` running, plus `gcx` on your `PATH` ([install notes](../../../development/telemetry.md#querying-with-gcx)). Run `gcx` from the repository root so it picks up `.gcx.yaml` and the `lgtm-local` context.
- **Hosted OTLP backend.** `OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_EXPORTER_OTLP_HEADERS` set in `apps/workshop/.env`.

## What's already there

| File                                         | What it gives you                                                                                                                                                                                                                                                            |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/workshop/src/server/TimedPoll.ts`      | The `TimedPoll` Workflow contract from Lecture 4, slide 5, plus a placeholder `layer` set to `Layer.empty` where you'll put `TimedPoll.toLayer(...)`.                                                                                                                        |
| `apps/workshop/src/server/ResultsSink.ts`    | `ResultsSink.deliver(snapshot, options?)` takes `DeliverOptions`, `{ readonly idempotencyKey: string }`, and `layerWebHook` sends the key as the `Idempotency-Key` HTTP header. Without options, it sends no header.                                                         |
| `packages/domain/src/Api.ts`                 | The dev API's `receiveWebhook` declares an optional `idempotency-key` header.                                                                                                                                                                                                |
| `apps/workshop/src/server/DevWebhook.ts`     | Already dedupes on the `Idempotency-Key` header. When a key repeats, it responds without storing again or incrementing `workshop.webhook.received`, and logs `Webhook skipped Poll N: Idempotency-Key <key> already stored`. It stores every delivery that omits the header. |
| `apps/workshop/src/server/TimedPolls.ts`     | `TimedPollsLayer(timers)` takes the layer that builds `PollTimer` and everything it runs on. `evict` drops the running timers and rebuilds that layer, so an evicted engine loses its in-memory runs just like an evicted Durable Object.                                    |
| `apps/workshop/test/RecordingResultsSink.ts` | Keeps `DeliveredResults` for accepted snapshots, and records the `idempotencyKey` of every delivery attempt, failed ones included, in `DeliveryAttempts`, a `Ref<ReadonlyArray<{ idempotencyKey: string \| undefined }>>`.                                                   |
| `apps/workshop/test/Suspended.ts`            | `suspended(input)` waits until the `TimedPoll` run for `input.pollId` suspends on its durable sleep. Call it before every `TestClock.adjust` in Step 2.                                                                                                                      |
| `apps/workshop/test/TestWebCrypto.ts`        | A `WebCrypto` layer whose SHA-256 answers from an already-resolved promise. The `PollTimer` test layer already provides it to cover the hash `DeliverResults` computes after the clock wakes the run in Steps 2 and 3.                                                       |
| `apps/workshop/test/TestApp.ts`              | Builds `TimedPollsLayer(PollTimer.layer)`. You add the engine and the workflow in Step 2.                                                                                                                                                                                    |
| `apps/workshop/test/TimedPolls.test.ts`      | Waits with `TestApp.delivered` so a started run reaches its time limit on the real event loop before the test moves the clock. A new test checks the receiver stores a repeated `Idempotency-Key` once.                                                                      |
| `apps/workshop/test/TimedPoll.test.ts`       | Two `it.todo` tests: `"two starts for one Poll give one execution"` and `"every delivery attempt carries the same Idempotency-Key"`.                                                                                                                                         |

Here is the declared workflow contract and placeholder already in `apps/workshop/src/server/TimedPoll.ts`:

```ts
export const TimedPoll = Workflow.make("TimedPoll", {
  payload: { pollId: PollId, duration: Schema.Duration },
  success: ResultsSnapshot,
  error: Schema.Union([PollNotFound, ResultsDeliveryFailed]),
  idempotencyKey: ({ pollId }) => String(pollId)
})

export const layer: Layer.Layer<
  never,
  never,
  WorkflowEngine.WorkflowEngine | WorkshopRoom | ResultsSink
> = Layer.empty
```

## Names

Keep these names exact so tests and telemetry queries match.

| What                     | Name                                                                                      | Notes                                                                                                      |
| ------------------------ | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Run span, kept           | `PollTimer.run`                                                                           | Exercise 2's root span with `root: true`, linked to the caller's span, with attribute `workshop.poll.id`   |
| Workflow tag             | `TimedPoll`                                                                               | Span `TimedPoll.execute` with attribute `executionId`, directly under `PollTimer.run`                      |
| Activities               | `ActivatePoll`, `ClosePoll`, `SnapshotResults`, `DeliverResults`                          | One span per activity name, each carrying `executionId`                                                    |
| Durable clock            | `TimeLimit`                                                                               | Span `WorkflowEngine.scheduleClock` with `name: "TimeLimit"`, resuming under `WorkflowEngine.deferredDone` |
| Delivery key attribute   | `idempotencyKey`                                                                          | Added by `Effect.annotateCurrentSpan` inside `DeliverResults`                                              |
| Retry helper span        | `Activity.retry/DeliverResults/1`                                                         | Emitted by `Activity.retry` between delivery attempts, along with its sleep span                           |
| Idempotency header       | `Idempotency-Key`                                                                         | Sent by `ResultsSink.layerWebHook`, read by `DevWebhook`                                                   |
| Exercise 2 metrics, kept | `workshop.timed_polls.started`, `.closed`, `.failed`, `.deliveries`, `.delivery.duration` | Same Prometheus names as Exercise 2, with `_total`, `_bucket`, `_sum`, and `_count` suffixes               |
| Receiver counter, wired  | `workshop.webhook.received`                                                               | Prometheus `workshop_webhook_received_total`                                                               |

For Poll 42, `Workflow.make` hashes `"9:TimedPoll:42"` to execution id `d91da05408bc5bdf0316d36077ae4f67`, and `Activity.idempotencyKey("DeliverResults")` hashes `"<executionId>-DeliverResults"` to `458ea40da8a3e3d8e62280192bedfc3a`.

## Steps

Work through Steps 1 to 4 in order. The bonus is a short explanation for the group discussion.

### Step 1: Write the workflow body

- **Goal.** Implement `layer` in `apps/workshop/src/server/TimedPoll.ts` with `TimedPoll.toLayer(...)`:
  1. Wrap each `WorkshopRoom` call and the delivery in `Activity.make` using the exact names `ActivatePoll`, `ClosePoll`, `SnapshotResults`, and `DeliverResults`. Use `PollNotFound` and `ResultsDeliveryFailed` as the activity error schemas, and set `ResultsSnapshot` as the `success` schema on `SnapshotResults`. The other three return `void`, which matches the default `Schema.Void`.
  2. Replace `Effect.sleep` with `DurableClock.sleep({ name: "TimeLimit", duration, inMemoryThreshold: 0 })`.
  3. Inside `DeliverResults`, compute the key with `Activity.idempotencyKey("DeliverResults")`, pass it to `sink.deliver(snapshot, { idempotencyKey })`, and put it on the span with `Effect.annotateCurrentSpan({ idempotencyKey })`.
  4. Retry `DeliverResults` with `Activity.retry({ schedule: Schedule.exponential("1 second"), times: 3 })`. Do not pass `includeAttempt: true` to `Activity.idempotencyKey`, so every attempt carries the same key.
  5. Keep all five Exercise 2 metrics: `started`, `closed`, `failed`, `deliveries` with `outcome` set to `ok`, `retried`, or `failed`, and the per-attempt delivery duration histogram.
- **File:** `apps/workshop/src/server/TimedPoll.ts`
- **Done when:** `pnpm check` passes. Nothing runs the workflow until Step 2, so a body that type-checks can still be wrong. Move on to Step 2 for test feedback.
- **Hints:**
  1. Look up `Workflow`, `Activity`, and `DurableClock` in `.repos/effect/packages/effect/src/workflow/` instead of guessing options.
  2. `WorkshopRoom.activatePoll` and `WorkshopRoom.closePoll` return `Poll`, so wrap them with `Effect.asVoid(...)` inside `ActivatePoll` and `ClosePoll` to match the default `Schema.Void` success schema.
  3. Without `inMemoryThreshold: 0`, `DurableClock.sleep` runs any sleep of 60 seconds or less as an in-memory `DurableClock/TimeLimit` activity, because `DurableClock.InMemoryThreshold` defaults to `60 seconds`. If that happens, the durable clock path never runs and the workflow never suspends or replays. The symptom shows up in Step 2: about a dozen tests fail with `Test timed out in 5000ms` and nothing in the output names the cause.
  4. Pipe `Activity.retry({ schedule: Schedule.exponential("1 second"), times: 3 })` directly onto the `DeliverResults` `Activity`. `Activity.retry` defaults its retry `name` to the activity's name when given a bare `Activity`. If you wrap the activity in another operator first, pass `name: "DeliverResults"` explicitly.
  5. The engine adds `executionId` to every activity span, not the delivery key or attempt number. `Effect.annotateCurrentSpan` inside `DeliverResults` is what puts the key on the span.
  6. Watch out for replay when placing metrics. Bare effects in the workflow body before `DurableClock.sleep` run again when the workflow resumes. Count `timedPollsStarted` at the start of `ActivatePoll` so it increments once per run, not once per replay. `timedPollsClosed` and `timedPollsFailed` can stay in the body. Count `closed` at the end, after delivery, since only the resumed run reaches that line. Count `failed` with `Effect.tapError` on the body: `PollNotFound` in `ActivatePoll` fails before the sleep so the run never suspends or replays, and any failure after the sleep happens only in the resumed run, so `failed` increments once in every case. Inside `DeliverResults`, `Activity.CurrentAttempt` is 1 on the first attempt, 2 on the first retry, and so on, which tells you whether a successful delivery had outcome `ok` or `retried`. Record the per-attempt duration inside `DeliverResults` too, and count outcome `failed` with `Effect.tapError` after `Activity.retry`.

### Step 2: Route `PollTimer.run` through the workflow

- **Goal.** Update `PollTimer.run` to call `TimedPoll.execute` inside its existing `PollTimer.run` span, without changing `PollTimerShape` or `PollTimer.run`'s signature. Provide `TimedPoll.layer` and `WorkflowEngine.layerMemory` in the `PollTimer` test layer, the Durable Object's layer in `apps/workshop/src/server/WorkshopObject.ts`, and `apps/workshop/test/TestApp.ts` so the full suite builds. In the `PollTimer` test layer, that's one changed line and one added line. In each test that moves the `TestClock`, add `yield* suspended(...)` before its first `TestClock.adjust`. For the metric tests, adding it once in `runToEnd` covers all of them.
- **Files:** `apps/workshop/src/server/PollTimer.ts`, `apps/workshop/src/server/WorkshopObject.ts`, `apps/workshop/test/PollTimer.test.ts`, `apps/workshop/test/TestApp.ts`
- **Done when:** `pnpm check` passes and all existing tests in `apps/workshop/test/PollTimer.test.ts` pass under `pnpm --filter @workshop/app test PollTimer`, with no change to the tests' logic beyond the `suspended` lines.
- **Hints:**
  1. `TimedPoll.toLayer(...)` returns `Layer.Layer<never, never, WorkflowEngine | WorkshopRoom | ResultsSink>`. It registers the workflow handler with `WorkflowEngine` when the layer is built. Provide `WorkflowEngine.layerMemory` underneath both `TimedPoll.layer` and `PollTimer.layer` so they share one engine instance.
  2. `TimedPoll.execute` needs `WorkflowEngine`, and `PollTimer.run`'s type doesn't allow it. Take the engine in `PollTimer.make` and give it to the run with `Effect.provideService(WorkflowEngine.WorkflowEngine, engine)`.
  3. `PollTimer.run` takes `duration: Duration.Input`, while the workflow payload expects a `Duration`, so pass `Duration.fromInputUnsafe(input.duration)` to `TimedPoll.execute`.
  4. The `PollTimer` test layer in `apps/workshop/test/PollTimer.test.ts` merges the two layers and adds the engine. It uses `Layer.provideMerge`, not `Layer.provide`, because `suspended` needs `WorkflowEngine` in the test itself. The snippets in this step import the module as a namespace, so `TimedPoll.layer` is the layer. In `TimedPoll.test.ts` and `Suspended.ts`, `TimedPoll` names the workflow itself, imported with `import { layer, TimedPoll }`, so `TimedPoll.execute` and `TimedPoll.poll` work there:

     ```ts
     import { WorkflowEngine } from "effect/workflow"
     import * as TimedPoll from "../src/server/TimedPoll.ts"
     import { suspended } from "./Suspended.ts"

     const TestLayer = (options?: { readonly failFirst: number }) =>
       Layer.mergeAll(PollTimer.layer, TimedPoll.layer).pipe(
         Layer.provideMerge(WorkflowEngine.layerMemory),
         Layer.provideMerge(TestWebCrypto),
         Layer.provideMerge(RecordingResultsSink(options)),
         Layer.provideMerge(WorkshopRoomLayer),
         Layer.provide(SqliteClient.layer({ filename: ":memory:" }))
         // ...fixed WorkshopConfig and per-test MetricRegistry, unchanged
       )
     ```

  5. In `apps/workshop/test/TestApp.ts`, pass the workflow and its engine to `TimedPollsLayer`. With the same two imports, change `TimedPollsLayer(PollTimer.layer)` to:

     ```ts
     TimedPollsLayer(
       Layer.merge(PollTimer.layer, TimedPoll.layer).pipe(
         Layer.provide(WorkflowEngine.layerMemory)
       )
     ).pipe(
       Layer.provide(appOptions?.resultsSink ?? ResultsSink.layerLogger)
     )
     ```

     The engine goes inside the argument, so `TimedPolls.evict` rebuilds it and drops its runs. The Timed Polls tests already wait with `TestApp.delivered`, so they need no change.

  6. In `apps/workshop/src/server/WorkshopObject.ts`, make the same change where the Durable Object builds `PollTimer.layer`, again importing `WorkflowEngine` and `* as TimedPoll`:

     ```ts
     Layer.merge(PollTimer.layer, TimedPoll.layer).pipe(
       Layer.provide(WorkflowEngine.layerMemory),
       Layer.provide(
         ResultsSink.layerFromUrl(webhookUrl).pipe(
           // ...unchanged
     ```

     Until you do, `pnpm typecheck` reports `TS2379` on that call with a hint about `exactOptionalPropertyTypes` and `undefined`. Ignore the hint. A few lines further down, the error says `Type 'WorkflowEngine' is not assignable`, which is the real cause.

  7. **Why `suspended` and `TestWebCrypto`.** The engine hashes execution ids and idempotency keys with WebCrypto, which digests on a worker thread outside `TestClock`'s control. `suspended` covers the start of a run. If a test moves the clock straight after forking the run, the clock can jump ahead before the durable sleep even starts, and the run hangs. Waiting on the workflow's own state avoids that race, just like Effect's own workflow tests do. If you leave out `suspended`, the first test fails with `expected 'draft' to equal 'active'` and most of the rest time out after 5 seconds. `TestWebCrypto` covers the hash inside `DeliverResults`. Because `Activity.idempotencyKey` runs after the clock wakes the run, real WebCrypto would let the retry sleeps start after the time the test already jumped to, so they'd never wake. `TestWebCrypto`'s SHA-256 answers from an already-resolved promise, so the run reaches its next sleep before `TestClock.adjust` looks for one. Here is `suspended`:

     ```ts
     // TimedPoll.execute hashes its execution id with WebCrypto, a real promise
     // TestClock can't drive. Wait until the run has suspended on its durable
     // sleep before moving the clock, or the clock jumps before the sleep starts.
     export const suspended = Effect.fnUntraced(function*(input: {
       readonly pollId: PollId
       readonly duration: Duration.Input
     }) {
       const executionId = yield* TimedPoll.executionId({
         pollId: input.pollId,
         duration: Duration.fromInputUnsafe(input.duration)
       })
       while (true) {
         const result = yield* TimedPoll.poll(executionId)
         if (Option.isSome(result) && result.value._tag === "Suspended") return
         yield* Effect.yieldNow
       }
     })
     ```

### Step 3: Write the two new tests

- **Goal.** Replace the two `it.todo` placeholders in `apps/workshop/test/TimedPoll.test.ts` with `it.effect` tests:
  1. `"two starts for one Poll give one execution"` checks that starting `TimedPoll` twice for the same `pollId` attaches to one execution, returns the same snapshot, and delivers once.
  2. `"every delivery attempt carries the same Idempotency-Key"` configures `RecordingResultsSink` with `{ failFirst: 2 }` and checks that all three attempts carry the same non-empty `idempotencyKey`.
- **File:** `apps/workshop/test/TimedPoll.test.ts`
- **Done when:** `pnpm check` passes and `pnpm test` passes with 0 todo and 286 passed in `@workshop/app`. `pnpm --filter @workshop/app test PollTimer TimedPoll` shows all three files green with 20 passed.
- **Hints:**
  1. Build the test layer the same way as `PollTimer.test.ts`: start with `TimedPoll.layer`, then `Layer.provideMerge` with `WorkflowEngine.layerMemory`, `TestWebCrypto`, `RecordingResultsSink`, and `WorkshopRoomLayer`, over in-memory SQLite and fixed `WorkshopConfig`. Test 2 needs `TestWebCrypto`. Without it, the key hash inside `DeliverResults` can leave the retry sleeps behind `TestClock`. That makes the retry tests flaky rather than failing every time, so a green run without it proves nothing.
  2. For test 1, fork two concurrent calls to `TimedPoll.execute` with `Effect.forkChild` for the same `pollId`, wait with `suspended`, adjust `TestClock`, and join both fibers. Assert that both return the same `ResultsSnapshot` and that `DeliveredResults` has length 1. You can also use `TimedPoll.executionId` to check that two payloads for the same `pollId` hash to one id.
  3. For test 2, pass `{ failFirst: 2 }` to `RecordingResultsSink`. Wait for the durable sleep with `suspended`, advance `TestClock` past the poll duration and retry backoff, then read `DeliveryAttempts` with `Ref.get`. Assert that `DeliveryAttempts` holds 3 attempts and all 3 carry the same defined `idempotencyKey`.

### Step 4: Check it in telemetry

- **Goal.** Run the app locally, execute a few Timed Polls, verify the fix across metrics, traces, and logs, and then run `--evict` to confirm the remaining gap.
- **Commands:**

  ```sh
  pnpm dev                  # app on http://localhost:1337 + Grafana stack on http://localhost:3000
  pnpm timed-poll --new-poll           # run a few times in a second terminal
  pnpm timed-poll --new-poll --evict   # run once at the end
  ```

  Pass `--new-poll` every time. Without it, the script reuses its first Poll, and since the workflow's idempotency key is the Poll id, a second run on the same Poll attaches to the finished run instead of starting a new one.

- **Done when:**
  - `received = closed` in Prometheus for the isolate your runs landed on, meaning `workshop_webhook_received_total` equals `workshop_timed_polls_closed_total` there.
  - A trace found by `executionId` shows `PollTimer.run` at the root with `TimedPoll.execute` directly under it, along with `ActivatePoll`, `ClosePoll`, `SnapshotResults`, `DeliverResults`, and `WorkflowEngine.scheduleClock` for `TimeLimit`. The resumed run sits under `WorkflowEngine.deferredDone`, which hangs under that first `scheduleClock`. It replays `ActivatePoll` in `0 ms`, followed by a second `scheduleClock` and a `WorkflowEngine.deferredResult` span, and shows two sibling `DeliverResults` spans with the same `idempotencyKey`.
  - The receiver's logs for that trace show one store and one skip.
  - After `pnpm timed-poll --new-poll --evict`, the Poll stays active and `started > closed + failed`. That is expected on `layerMemory`.

## `gcx` queries

Run these from the repository root so `gcx` reads `.gcx.yaml`. Wait for a `pnpm timed-poll --new-poll` run to finish before querying so its spans and logs have flushed.

The metric queries group by `isolate`. The 30-minute window still holds your Exercise 2 runs, which received two webhooks per closed Poll, so a plain sum doesn't balance. Every code change reloads the Worker and starts a new isolate, so look at the newest isolate, the one whose counts match the runs you just made.

### Metrics: `received = closed`

```sh
# Compares closed Polls to received webhooks per isolate; expects them to match for your newest isolate.
gcx metrics query -o table \
  'sum by (isolate, __name__) (last_over_time({__name__=~"workshop_(timed_polls_closed|webhook_received)_total"}[30m]))'
```

```sh
# Computes extra webhook deliveries per isolate; expects 0 for your newest isolate.
gcx metrics query -o table \
  'sum by (isolate) (last_over_time(workshop_webhook_received_total[30m])) - sum by (isolate) (last_over_time(workshop_timed_polls_closed_total[30m]))'
```

### Traces: find a run by `executionId`

First list recent workflow runs to get a `TRACE_ID`, or pull an `executionId` from one of them. Each run is its own trace, rooted at `PollTimer.run` with `TimedPoll.execute` directly under it:

```sh
# Lists recent TimedPoll.execute spans; expects one trace per completed run.
gcx traces query --since 30m -o table \
  '{ resource.service.name = "workshop" && name = "TimedPoll.execute" }'
```

Inspect one trace to see the `PollTimer.run` root with `workshop.poll.id` and a link to the request that started it, the `executionId` on `TimedPoll.execute`, the replayed `ActivatePoll` under `WorkflowEngine.deferredDone`, and both `DeliverResults` spans with the same key:

```sh
# Prints the span tree and attributes for one TRACE_ID.
gcx traces get -o table <TRACE_ID>
```

Without `-o table`, `gcx` detects a coding agent and prints raw OTLP JSON instead of a tree. The table drops leading zeros from trace ids, so pad a short id with `0`s on the left to 32 characters before passing it to the logs query below.

Once you have an `executionId`, such as `d91da05408bc5bdf0316d36077ae4f67` for Poll 42, you can look up its trace directly:

```sh
# Finds the workflow trace for a specific executionId.
gcx traces query --since 30m -o table \
  '{ resource.service.name = "workshop" && span.executionId = "<EXECUTION_ID>" }'
```

You can also open `<TRACE_ID>` in Grafana at `http://localhost:3000/explore` using the Tempo datasource to view the waterfall. `PollTimer.run` sits at the root with `TimedPoll.execute` directly under it, followed by `ActivatePoll` and `WorkflowEngine.scheduleClock` with `name = "TimeLimit"` before the wait. After the wait, `WorkflowEngine.deferredDone` holds the `0 ms` replayed `ActivatePoll`, `ClosePoll`, `SnapshotResults`, and the two `DeliverResults` attempts separated by `Activity.retry/DeliverResults/1` and its sleep span.

### Logs: one store and one skip

Use the `TRACE_ID` from the trace query above. The receiver logs the first attempt as `Webhook stored Poll N "<question>": … (total T)` and the retry as `Webhook skipped Poll N: Idempotency-Key <key> already stored`, with the same key as the `DeliverResults` spans:

```sh
# Reads workshop logs for one trace; expects one stored line and one skipped line for the same key.
gcx logs query --since 30m -o table \
  '{service_name="workshop"} | trace_id="<TRACE_ID>"'
```

### Eviction check (`--evict`)

Run `pnpm timed-poll --new-poll --evict`, then check the run counters:

```sh
# Compares started, closed, and failed counters per isolate; after --evict, expects started > closed + failed for your newest isolate.
gcx metrics query -o table \
  'sum by (isolate, __name__) (last_over_time({__name__=~"workshop_timed_polls_(started|closed|failed)_total"}[30m]))'
```

There's no `failed` row unless a run has failed, so expect only `started` and `closed`.

### Using another backend

If you export to a hosted OTLP backend instead of the local Grafana stack, run the same three checks in that platform's UI or CLI:

1. Sum `workshop.webhook.received` and `workshop.timed_polls.closed` across `isolate` to confirm they match, and compare `started` against `closed + failed` after `--evict`.
2. Search traces for `name = "TimedPoll.execute"` or `executionId = "<EXECUTION_ID>"` and inspect the `WorkflowEngine.scheduleClock`, `WorkflowEngine.deferredDone`, and `DeliverResults` spans.
3. Filter `workshop` logs by that `trace_id` to confirm one store and one skip.

## Bonus

No code required. Using the trace from Step 4, be ready to explain:

1. Why `pnpm timed-poll --new-poll --evict` still loses the run even though `TimedPoll` uses `Activity.make` and `DurableClock.sleep`.
2. What has to change so `--evict` survives, namely the `WorkflowEngine` layer rather than `TimedPoll.ts`.

That swap is Lecture 5 and Exercise 4.

## If you're stuck

The reference solution lives on `exercise/3-workflow-solution`, one commit on top of `exercise/3-workflow`. Try on your own first, then compare without leaving your branch:

```sh
git diff exercise/3-workflow origin/exercise/3-workflow-solution
```

The solution branch only exists as `origin/...` until you check it out, so name it that way.

## Discussion questions

1. **The split.** What became an `Activity`, and what stayed in the body? Why does that matter on replay?
2. **The key.** Why is the key the same on every attempt? What would `includeAttempt: true` do?
3. **The trace.** What showed replay in the trace? Why were there two `DeliverResults` spans with the same key?
4. **The eviction.** Why did `--evict` still lose the run? What has to change so it survives?
