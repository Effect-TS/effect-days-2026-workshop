```yaml
clicks: 1
class: code
```

<div class="eyebrow">The seams</div>

# Tests stay in-process

<div class="d10v2">
<div class="d10v2-code">

````md magic-move
```ts
it.effect("closes the Poll when the time limit passes", () =>
  Effect.gen(function*() {
    const timer = yield* PollTimer.PollTimer
    const poll = yield* addPoll

    const fiber = yield* timer.run({
      pollId: poll.id,
      duration: "60 seconds"
    }).pipe(Effect.forkChild)
    yield* TestClock.adjust("60 seconds")
    const snapshot = yield* Fiber.join(fiber)
    assert.strictEqual(snapshot.status, "closed")
  }).pipe(Effect.provide(TestLayer())))

const TestLayer = (options?: { readonly failFirst: number }) =>
  PollTimer.layer.pipe(
    Layer.provideMerge(TestWebCrypto),
    Layer.provideMerge(RecordingResultsSink(options)),
    Layer.provideMerge(WorkshopRoomLayer),
    Layer.provide(SqliteClient.layer({ filename: ":memory:" })),
    Layer.provide(TestConfig)
  )
```

```ts {10,17,18}
it.effect("closes the Poll when the time limit passes", () =>
  Effect.gen(function*() {
    const timer = yield* PollTimer.PollTimer
    const poll = yield* addPoll

    const fiber = yield* timer.run({
      pollId: poll.id,
      duration: "60 seconds"
    }).pipe(Effect.forkChild)
    yield* suspended({ pollId: poll.id, duration: "60 seconds" })
    yield* TestClock.adjust("60 seconds")
    const snapshot = yield* Fiber.join(fiber)
    assert.strictEqual(snapshot.status, "closed")
  }).pipe(Effect.provide(TestLayer())))

const TestLayer = (options?: { readonly failFirst: number }) =>
  Layer.mergeAll(PollTimer.layer, TimedPoll.layer).pipe(
    Layer.provideMerge(WorkflowEngine.layerMemory),
    Layer.provideMerge(TestWebCrypto),
    Layer.provideMerge(RecordingResultsSink(options)),
    Layer.provideMerge(WorkshopRoomLayer),
    Layer.provide(SqliteClient.layer({ filename: ":memory:" })),
    Layer.provide(TestConfig)
  )
```
````

</div>

<Dur10v2Margin :step="$clicks" />

</div>

<style>
.d10v2 {
  display: grid;
  grid-template-columns: 640px 1fr;
  gap: 20px;
  height: 500px;
}
</style>

<!--
- Here is `apps/workshop/test/PollTimer.test.ts` before wiring the workflow, trimmed to fit
  - Top bracket is `Test body`, labeled `Exercise 1, as written`. Bottom bracket is `Layers`, labeled `real services, edges swapped`
  - Real `PollTimer` and `WorkshopRoom` run in the middle, with only the edges swapped: `RecordingResultsSink`, in-memory `SqliteClient`, fixed config, and `TestWebCrypto`
  - `PollTimer.run` keeps its contract and calls `TimedPoll.execute`, so the existing tests stay pointed at `PollTimer`
  - Note if asked what was trimmed from the real file: the real test checks the Poll is still `active` at 59 seconds, then advances 1 second to `closed`. The slide moves the clock once. `TestConfig` stands in for the inlined `WorkshopConfig` layer, the per-test `Metric.MetricRegistry` is omitted, and `TestWebCrypto` comes pre-wired on the `exercise/3-workflow` starter branch
- [click] Three lines highlight in the code and both margin brackets turn green: `+1 line: wait for the sleep` and `2 lines: the workflow and its engine`
  - Test body gains one line before `TestClock.adjust`: `yield* suspended({ pollId: poll.id, duration: "60 seconds" })`. None of the test assertions change
  - Why `suspended` is needed: `TimedPoll.execute` hashes its execution id with WebCrypto, a real promise `TestClock` cannot drive. Calling `TestClock.adjust` right after `Effect.forkChild` can move the clock before the durable sleep starts, hanging the run
  - `apps/workshop/test/Suspended.ts` defines `suspended` as an `Effect.fnUntraced` helper that polls `TimedPoll.poll(executionId)` with `Effect.yieldNow` until it returns `Suspended`. Effect's own workflow tests wait the same way
  - In Exercise 3, add `yield* suspended(...)` before the first `TestClock.adjust` in every clock-moving test. Putting it once in `runToEnd` covers all five Exercise 2 metric tests; the `PollNotFound` test never moves the clock
  - `TestLayer` changes two lines: `Layer.mergeAll(PollTimer.layer, TimedPoll.layer)` registers the workflow beside `PollTimer`, and `Layer.provideMerge(WorkflowEngine.layerMemory)` provides one shared engine under both
  - Why `Layer.provideMerge` instead of `Layer.provide`: `suspended` calls `TimedPoll.poll` in the test body, so the test needs `WorkflowEngine` in context
  - Why `TestWebCrypto` is in `TestLayer`: `DeliverResults` hashes its idempotency key after `TestClock.adjust` wakes the sleep. Real WebCrypto hashes on a worker thread, so retry sleeps would register behind the moved clock and never wake. `apps/workshop/test/TestWebCrypto.ts` answers SHA-256 from an already-resolved promise using Node's `createHash("sha256")`
- Everything still runs in-process with no Cloudflare runtime and no external storage
  - `TestClock.adjust` steps straight past `DurableClock.sleep` with no real waiting, keeping Block 1's fast feedback loop
  - Pacing note: if running short on time, mention the two new `TimedPoll.test.ts` tests and the under-two-second run here and skip the next slide

→ Run the suite and see what that loop looks like.
-->
