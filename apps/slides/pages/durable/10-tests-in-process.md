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
      duration: "10 seconds"
    }).pipe(Effect.forkChild)
    yield* TestClock.adjust("10 seconds")

    const snapshot = yield* Fiber.join(fiber)
    assert.strictEqual(snapshot.status, "closed")
  }).pipe(Effect.provide(TestLayer())))

const TestLayer = (options?: { readonly failFirst: number }) =>
  PollTimer.layer.pipe(
    Layer.provideMerge(RecordingResultsSink(options)),
    Layer.provideMerge(WorkshopRoomLayer),
    Layer.provide(SqliteClient.layer({ filename: ":memory:" })),
    Layer.provide(TestConfig)
  )
```

```ts {10,18,23}
it.effect("closes the Poll when the time limit passes", () =>
  Effect.gen(function*() {
    const timer = yield* PollTimer.PollTimer
    const poll = yield* addPoll

    const fiber = yield* timer.run({
      pollId: poll.id,
      duration: "10 seconds"
    }).pipe(Effect.forkChild)
    yield* suspended({ pollId: poll.id, duration: "10 seconds" })
    yield* TestClock.adjust("10 seconds")

    const snapshot = yield* Fiber.join(fiber)
    assert.strictEqual(snapshot.status, "closed")
  }).pipe(Effect.provide(TestLayer())))

const TestLayer = (options?: { readonly failFirst: number }) =>
  Layer.mergeAll(PollTimer.layer, TimedPoll.layer).pipe(
    Layer.provideMerge(RecordingResultsSink(options)),
    Layer.provideMerge(WorkshopRoomLayer),
    Layer.provide(SqliteClient.layer({ filename: ":memory:" })),
    Layer.provide(TestConfig),
    Layer.provide(WorkflowEngine.layerMemory)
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
- Exercise 1's `PollTimer` test file, ready for the workflow rewrite
  - Top: the first test (trimmed); bottom: `TestLayer` (`TestConfig` stands in for the inlined `WorkshopConfig` layer)
  - `PollTimer.run` keeps its signature and calls `TimedPoll.execute`, so the tests still go through `PollTimer`
- [click] Three lines change, and the test's logic doesn't
  - Body, one line: `suspended` waits until the run has suspended on its durable sleep, then the `TestClock` moves
  - Why: the engine hashes the execution id with WebCrypto, a real promise the `TestClock` can't drive. Move the clock straight after the fork and it can jump before the sleep starts; the run hangs
  - `suspended` is a small `Effect.fnUntraced` test helper that polls `TimedPoll.poll` until it reports `Suspended`. Effect's own workflow tests wait the same way
  - Layers, two lines: `TimedPoll.layer` registers the workflow, `WorkflowEngine.layerMemory` runs it, and both share one engine
  - Still in-process: in-memory SQLite, recording sink, no Cloudflare, no external storage
- `TestClock` still drives the 10-second durable sleep with no real waiting
- The sub-second feedback loop survives the rewrite

→ Run the suite and see what that loop looks like.
-->
