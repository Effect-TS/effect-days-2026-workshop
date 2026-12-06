# Exercise 3: Migrate the Timed Poll to a Workflow

## What you'll do

You will rewrite the Timed Poll as an `effect/workflow` Workflow running on `WorkflowEngine.layerMemory`, keeping `PollTimer`'s interface so nothing that calls it has to change. When you are done:

- The Exercise 1 and 2 `PollTimer` tests still pass. Their logic doesn't change: each test that moves the `TestClock` gains one line, `yield* suspended(...)`, before its first `TestClock.adjust` (the metric tests get it through their shared `runToEnd` helper).
- Every retried webhook delivery carries one `Idempotency-Key`, and the dev receiver stores the results once (`received = closed`).
- The workflow engine's spans show each activity, the durable sleep, replay, and both delivery attempts in one trace.

This exercise gives the Timed Poll a durable shape, not crash survival. `WorkflowEngine.layerMemory` keeps its journal and clocks in the isolate's memory, so `pnpm timed-poll --new-poll --evict` will still lose the run. Exercise 4 swaps the engine for persisted storage without changing your workflow.

You have 20 minutes: 10 minutes to build with your coding agent, 5 minutes to compare with the people next to you, and the last 5 minutes to discuss as a room. Point your coding agent at `AGENTS.md`, `.repos/effect/packages/effect/src/workflow/`, and this handout, then use `pnpm check`, `pnpm test`, and `gcx` to steer it.

## Before you start

Switch to the starter branch and check what passes before making any changes:

```sh
git switch exercise/3-workflow
pnpm check
pnpm --filter @workshop/app test PollTimer TimedPoll
```

`exercise/3-workflow` sits on top of `exercise/2-telemetry-solution`. The filter also matches `TimedPolls.test.ts`, so it runs three files: `PollTimer.test.ts` and `TimedPolls.test.ts` pass, and `TimedPoll.test.ts` is skipped because it only has two `it.todo` tests (18 passed, 2 todo). `pnpm test` passes, with 284 passed and 2 todo in `@workshop/app`.

For Step 4, you need the same telemetry backend you used in Exercise 2:

- **Local Grafana stack (default).** Docker (or `DOCKER_BIN=podman`) running, plus `gcx` on your `PATH`. Run `gcx` from the repository root so it picks up `.gcx.yaml` (context `lgtm-local`).
- **Hosted OTLP backend.** `OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_EXPORTER_OTLP_HEADERS` set in `apps/workshop/.env`.

## What's already there

| File                                         | What it gives you                                                                                                                                                                                                                                                                |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/workshop/src/server/TimedPoll.ts`      | The `TimedPoll` Workflow contract (from Lecture 4, slide 5) and a placeholder `layer` (`Layer.empty`) where you will put `TimedPoll.toLayer(...)`.                                                                                                                               |
| `apps/workshop/src/server/ResultsSink.ts`    | `ResultsSink.deliver(snapshot, options?)` takes `DeliverOptions`, `{ readonly idempotencyKey: string }`, and `layerWebHook` sends the key as the `Idempotency-Key` HTTP header. Without options, it sends no header.                                                             |
| `packages/domain/src/Api.ts`                 | The dev API's `receiveWebhook` declares an optional `idempotency-key` header.                                                                                                                                                                                                    |
| `apps/workshop/src/server/DevWebhook.ts`     | Already dedupes on the `Idempotency-Key` header. A repeated key is answered without storing again or incrementing `workshop.webhook.received`, and logged as `Webhook skipped Poll N: Idempotency-Key <key> already stored`. A delivery without the header is stored every time. |
| `apps/workshop/src/server/TimedPolls.ts`     | `TimedPollsLayer(timers)` takes the layer that builds `PollTimer` and everything it runs on. `evict` drops the running timers and rebuilds that layer, so an evicted engine's runs are dropped, as in an evicted Durable Object.                                                 |
| `apps/workshop/test/RecordingResultsSink.ts` | Keeps `DeliveredResults` for accepted snapshots, and records the `idempotencyKey` of every delivery attempt (including failed ones) in `DeliveryAttempts`, a `Ref<ReadonlyArray<{ idempotencyKey: string \| undefined }>>`.                                                      |
| `apps/workshop/test/Suspended.ts`            | `suspended(input)`: waits until the `TimedPoll` run for `input.pollId` has suspended on its durable sleep. Use it before every `TestClock.adjust` (Step 2).                                                                                                                      |
| `apps/workshop/test/TestWebCrypto.ts`        | A `WebCrypto` layer whose SHA-256 answers from an already-resolved promise. The `PollTimer` test layer already provides it. It covers the hash `DeliverResults` takes after the clock wakes the run (Steps 2 and 3).                                                             |
| `apps/workshop/test/TestApp.ts`              | Builds `TimedPollsLayer(PollTimer.layer)`. You add the engine and the workflow in Step 2.                                                                                                                                                                                        |
| `apps/workshop/test/TimedPolls.test.ts`      | Waits with `TestApp.delivered` so a started run reaches its time limit on the real event loop before the test moves the clock. A new test checks the receiver stores a repeated `Idempotency-Key` once.                                                                          |
| `apps/workshop/test/TimedPoll.test.ts`       | Two `it.todo` tests: `"two starts for one Poll give one execution"` and `"every delivery attempt carries the same Idempotency-Key"`.                                                                                                                                             |

The declared workflow contract and the placeholder in `apps/workshop/src/server/TimedPoll.ts`:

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

| What                      | Name                                                                                      | Notes                                                                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Run span (kept)           | `PollTimer.run`                                                                           | Exercise 2's root span: `root: true`, linked to the caller's span, attribute `workshop.poll.id`        |
| Workflow tag              | `TimedPoll`                                                                               | Span `TimedPoll.execute` with attribute `executionId`, directly under `PollTimer.run`                  |
| Activities                | `ActivatePoll`, `ClosePoll`, `SnapshotResults`, `DeliverResults`                          | One span per activity name, each carrying `executionId`                                                |
| Durable clock             | `TimeLimit`                                                                               | Span `WorkflowEngine.scheduleClock` (`name: "TimeLimit"`), resumes under `WorkflowEngine.deferredDone` |
| Delivery key attribute    | `idempotencyKey`                                                                          | Added by `Effect.annotateCurrentSpan` inside `DeliverResults`                                          |
| Retry helper span         | `Activity.retry/DeliverResults/1`                                                         | Emitted by `Activity.retry` between delivery attempts, along with its sleep span                       |
| Idempotency header        | `Idempotency-Key`                                                                         | Sent by `ResultsSink.layerWebHook`, read by `DevWebhook`                                               |
| Exercise 2 metrics (kept) | `workshop.timed_polls.started`, `.closed`, `.failed`, `.deliveries`, `.delivery.duration` | Same Prometheus names as Exercise 2 (`_total`, `_bucket`, `_sum`, `_count`)                            |
| Receiver counter (wired)  | `workshop.webhook.received`                                                               | Prometheus `workshop_webhook_received_total`                                                           |

For Poll 42, `Workflow.make` hashes `"9:TimedPoll:42"` to execution id `d91da05408bc5bdf0316d36077ae4f67`, and `Activity.idempotencyKey("DeliverResults")` hashes `"<executionId>-DeliverResults"` to `458ea40da8a3e3d8e62280192bedfc3a`.

## Steps

Work through Steps 1 to 4 in order. The bonus is a short explanation for the group discussion.

### Step 1: Write the workflow body

- **Goal.** Implement `layer` in `apps/workshop/src/server/TimedPoll.ts` with `TimedPoll.toLayer(...)`:
  1. Wrap each `WorkshopRoom` call and the delivery in `Activity.make` using the exact names `ActivatePoll`, `ClosePoll`, `SnapshotResults`, and `DeliverResults`. Use `PollNotFound` and `ResultsDeliveryFailed` as the activity error schemas, and `ResultsSnapshot` as the `success` schema on `SnapshotResults` (the other three return `void`, which is the default `Schema.Void`).
  2. Replace `Effect.sleep` with `DurableClock.sleep({ name: "TimeLimit", duration, inMemoryThreshold: 0 })`.
  3. Inside `DeliverResults`, compute the key with `Activity.idempotencyKey("DeliverResults")`, pass it to `sink.deliver(snapshot, { idempotencyKey })`, and put it on the span with `Effect.annotateCurrentSpan({ idempotencyKey })`.
  4. Retry `DeliverResults` with `Activity.retry({ schedule: Schedule.exponential("1 second"), times: 3 })`. Do not pass `includeAttempt: true` to `Activity.idempotencyKey`, so every attempt carries the same key.
  5. Keep all five Exercise 2 metrics: `started`, `closed`, `failed`, `deliveries` (with `outcome`: `ok`, `retried`, or `failed`), and the per-attempt delivery duration histogram.
- **File:** `apps/workshop/src/server/TimedPoll.ts`
- **Done when:** `pnpm check` passes.
- **Hints:**
  1. Look up `Workflow`, `Activity`, and `DurableClock` in `.repos/effect/packages/effect/src/workflow/` instead of guessing options.
  2. `WorkshopRoom.activatePoll` and `WorkshopRoom.closePoll` return `Poll`, so wrap them with `Effect.asVoid(...)` inside `ActivatePoll` and `ClosePoll` to match the default `Schema.Void` success schema.
  3. Without `inMemoryThreshold: 0`, `DurableClock.sleep` runs any sleep of 60 seconds or less (`DurableClock.InMemoryThreshold` defaults to `60 seconds`) as an in-memory activity (`DurableClock/TimeLimit`). The durable clock path never runs and the workflow never suspends or replays.
  4. Pipe `Activity.retry({ schedule: Schedule.exponential("1 second"), times: 3 })` directly onto the `DeliverResults` `Activity`. `Activity.retry` defaults its retry `name` to the activity's name when given a bare `Activity`; if you wrap the activity in another operator first, you have to pass `name: "DeliverResults"` explicitly.
  5. The engine adds `executionId` to every activity span, not the delivery key or attempt number. `Effect.annotateCurrentSpan` inside `DeliverResults` is what puts the key on the span.
  6. Remember replay when placing metrics. Bare effects in the workflow body before `DurableClock.sleep` run again when the workflow resumes. Count `timedPollsStarted` at the start of `ActivatePoll` so it increments once per run, not once per replay. `timedPollsClosed` and `timedPollsFailed` can stay in the body: count `closed` at the end, after the delivery, and `failed` with `Effect.tapError` on the body. Only the run that resumes after the sleep gets that far. Inside `DeliverResults`, `Activity.CurrentAttempt` (1 on the first attempt, 2 on the first retry, and so on) tells you whether a successful delivery had outcome `ok` or `retried`. Record the per-attempt duration inside `DeliverResults` too, and count outcome `failed` with `Effect.tapError` after `Activity.retry`.

### Step 2: Route `PollTimer.run` through the workflow

- **Goal.** Update `PollTimer.run` to call `TimedPoll.execute` inside its existing `PollTimer.run` span, keeping `PollTimerShape` and `PollTimer.run`'s signature unchanged. Provide `TimedPoll.layer` and `WorkflowEngine.layerMemory` in the `PollTimer` test layer (one changed line, one added line), in the Durable Object's layer in `apps/workshop/src/server/WorkshopObject.ts`, and in `apps/workshop/test/TestApp.ts` so the full suite builds. In each test that moves the `TestClock`, add `yield* suspended(...)` before its first `TestClock.adjust` (for the metric tests, once in `runToEnd`).
- **Files:** `apps/workshop/src/server/PollTimer.ts`, `apps/workshop/src/server/WorkshopObject.ts`, `apps/workshop/test/PollTimer.test.ts`, `apps/workshop/test/TestApp.ts`
- **Done when:** `pnpm check` passes and all existing tests in `apps/workshop/test/PollTimer.test.ts` pass under `pnpm --filter @workshop/app test PollTimer`, with no change to the tests' logic beyond the `suspended` lines.
- **Hints:**
  1. `TimedPoll.toLayer(...)` returns `Layer.Layer<never, never, WorkflowEngine | WorkshopRoom | ResultsSink>`. It registers the workflow handler with `WorkflowEngine` when the layer is built. Provide `WorkflowEngine.layerMemory` underneath both `TimedPoll.layer` and `PollTimer.layer` so they share one engine instance.
  2. `TimedPoll.execute` needs `WorkflowEngine`, and `PollTimer.run`'s type doesn't allow it. Take the engine in `PollTimer.make` and give it to the run with `Effect.provideService(WorkflowEngine.WorkflowEngine, engine)`.
  3. `PollTimer.run` takes `duration: Duration.Input`, and the payload wants a `Duration`: pass `Duration.fromInputUnsafe(input.duration)` to `TimedPoll.execute`.
  4. The `PollTimer` test layer in `apps/workshop/test/PollTimer.test.ts` merges the two layers and adds the engine. It uses `Layer.provideMerge`, not `Layer.provide`, because `suspended` needs `WorkflowEngine` in the test itself:

     ```ts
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

  5. In `apps/workshop/test/TestApp.ts`, pass the workflow and its engine to `TimedPollsLayer`. Change `TimedPollsLayer(PollTimer.layer)` to:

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

  6. **Why `suspended` and `TestWebCrypto`.** The engine hashes execution ids and idempotency keys with WebCrypto, which digests on a worker thread that `TestClock` doesn't control. `suspended` covers the start of a run: if a test moves the clock straight after forking the run, the clock can jump before the durable sleep starts, and the run hangs. It waits on the workflow's own state instead, the way Effect's workflow tests do. `TestWebCrypto` covers the hash inside `DeliverResults`: `Activity.idempotencyKey` runs after the clock wakes the run, and with real WebCrypto the retry sleeps would start after the time the test moved to and never wake. Its SHA-256 answers from an already-resolved promise, so the run reaches its next sleep before `TestClock.adjust` looks for one. Here is `suspended`:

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
  1. `"two starts for one Poll give one execution"`: starting `TimedPoll` twice for the same `pollId` attaches to one execution, returns the same snapshot, and delivers once.
  2. `"every delivery attempt carries the same Idempotency-Key"`: when `RecordingResultsSink` fails the first two attempts (`{ failFirst: 2 }`), all three attempts carry the same non-empty `idempotencyKey`.
- **File:** `apps/workshop/test/TimedPoll.test.ts`
- **Done when:** `pnpm check` passes and `pnpm test` passes with 0 todo (286 passed in `@workshop/app`). `pnpm --filter @workshop/app test PollTimer TimedPoll` shows all three files green, 20 passed.
- **Hints:**
  1. Build the test layer the same way as `PollTimer.test.ts`: `TimedPoll.layer`, then `Layer.provideMerge` with `WorkflowEngine.layerMemory`, `TestWebCrypto`, `RecordingResultsSink`, and `WorkshopRoomLayer`, over in-memory SQLite and fixed `WorkshopConfig`. Test 2 needs `TestWebCrypto`: without it, the key hash inside `DeliverResults` leaves the retry sleeps behind the `TestClock`.
  2. For test 1, you can call `TimedPoll.execute` twice concurrently (both forked with `Effect.forkChild`) for the same `pollId`, wait with `suspended`, adjust `TestClock`, join both fibers, and assert both returned the same `ResultsSnapshot` while `DeliveredResults` has length 1. `TimedPoll.executionId` also lets you assert that two payloads for the same `pollId` hash to one id.
  3. For test 2, pass `{ failFirst: 2 }` to `RecordingResultsSink`, advance `TestClock` past the poll duration and retry backoff (after `suspended` for the durable sleep), then read `DeliveryAttempts` with `Ref.get`. Assert there are 3 recorded attempts and all 3 have the same defined `idempotencyKey`.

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
  - `received = closed` in Prometheus (`workshop_webhook_received_total` equals `workshop_timed_polls_closed_total`).
  - One trace found by `executionId` shows `PollTimer.run` at the root with `TimedPoll.execute` directly under it, each activity span (`ActivatePoll`, `ClosePoll`, `SnapshotResults`, `DeliverResults`), `WorkflowEngine.scheduleClock` for `TimeLimit`, the resumed run under `WorkflowEngine.deferredDone` replaying `ActivatePoll` in `0 ms`, and two sibling `DeliverResults` spans carrying the same `idempotencyKey`.
  - The receiver's logs for that trace show one store and one skip.
  - After `pnpm timed-poll --new-poll --evict`, the Poll stays active and `started > closed + failed`. That is expected on `layerMemory`.

## `gcx` queries

Run these from the repository root so `gcx` reads `.gcx.yaml`. Wait for a `pnpm timed-poll --new-poll` run to finish before querying so its spans and logs have flushed.

### Metrics: `received = closed`

```sh
# Compares closed Polls to received webhooks summed across isolates; expects them to match.
gcx metrics query -o table \
  'sum by (__name__) (last_over_time({__name__=~"workshop_(timed_polls_closed|webhook_received)_total"}[30m]))'
```

```sh
# Computes extra webhook deliveries across isolates; expects 0.
gcx metrics query -o table \
  'sum(last_over_time(workshop_webhook_received_total[30m])) - sum(last_over_time(workshop_timed_polls_closed_total[30m]))'
```

### Traces: find a run by `executionId`

First list recent workflow runs to get a `TRACE_ID` (or look up the `executionId` from a trace). Each run is a trace of its own, rooted at `PollTimer.run`, with `TimedPoll.execute` directly under it:

```sh
# Lists recent TimedPoll.execute spans; expects one trace per completed run.
gcx traces query --since 30m -o table \
  '{ resource.service.name = "workshop" && name = "TimedPoll.execute" }'
```

Inspect one trace to see its `PollTimer.run` root (with `workshop.poll.id` and a link to the request that started it), the `executionId` on `TimedPoll.execute`, its replayed `ActivatePoll` under `WorkflowEngine.deferredDone`, and both `DeliverResults` spans with the same key:

```sh
# Prints the span tree and attributes for one TRACE_ID.
gcx traces get <TRACE_ID>
```

Once you have an `executionId` (for example `d91da05408bc5bdf0316d36077ae4f67` for Poll 42), you can find its trace directly:

```sh
# Finds the workflow trace for a specific executionId.
gcx traces query --since 30m -o table \
  '{ resource.service.name = "workshop" && span.executionId = "<EXECUTION_ID>" }'
```

You can also open `<TRACE_ID>` in Grafana (`http://localhost:3000/explore`, Tempo datasource) to view the waterfall: `PollTimer.run` at the root, `TimedPoll.execute` under it, `ActivatePoll` and `WorkflowEngine.scheduleClock` (`name = "TimeLimit"`) before the wait, then `WorkflowEngine.deferredDone` containing the `0 ms` replayed `ActivatePoll`, `ClosePoll`, `SnapshotResults`, and the two `DeliverResults` attempts (with `Activity.retry/DeliverResults/1` and its sleep span between them).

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
# Compares started, closed, and failed counters across isolates; after --evict, expects started > closed + failed.
gcx metrics query -o table \
  'sum by (__name__) (last_over_time({__name__=~"workshop_timed_polls_(started|closed|failed)_total"}[30m]))'
```

### Using another backend

If you export to a hosted OTLP backend instead of the local Grafana stack, run the same three checks in that platform's UI or CLI:

1. Sum `workshop.webhook.received` and `workshop.timed_polls.closed` across `isolate` (they should match), and check `started` against `closed + failed` after `--evict`.
2. Search traces for `name = "TimedPoll.execute"` or `executionId = "<EXECUTION_ID>"` and inspect the `WorkflowEngine.scheduleClock`, `WorkflowEngine.deferredDone`, and `DeliverResults` spans.
3. Filter `workshop` logs by that `trace_id` to confirm one store and one skip.

## Bonus

No code required. Using the trace from Step 4, be ready to explain:

1. Why `pnpm timed-poll --new-poll --evict` still loses the run even though `TimedPoll` uses `Activity.make` and `DurableClock.sleep`.
2. What has to change to make `--evict` survive (the `WorkflowEngine` layer, not `TimedPoll.ts`).

That swap is Lecture 5 and Exercise 4.

## If you're stuck

The reference solution lives on `exercise/3-workflow-solution`, one commit on top of `exercise/3-workflow`. Try on your own first, then compare without leaving your branch:

```sh
git diff exercise/3-workflow exercise/3-workflow-solution
```

## Discussion questions

1. **The boundary.** Which parts of `PollTimer` moved into `Activity.make` calls, and which stayed in the workflow body? What breaks if you move a metric counter or clock read into the wrong side?
2. **The threshold.** What did the trace look like before and after `inMemoryThreshold: 0`? Why does `WorkflowEngine.layerMemory` default to 60 seconds?
3. **The key.** Both `DeliverResults` spans in the trace carried the same key, and the first still timed out. Why did `received = closed` hold anyway? What would have happened with `includeAttempt: true`?
4. **The seam.** What changed in `PollTimer`'s callers and existing tests? What still breaks under `--evict`, and which layer will Exercise 4 swap to fix it?
