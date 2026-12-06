```yaml
clicks: 2
class: code
```

<div class="eyebrow">Hierarchy by default</div>

# How a span finds its parent

<FiberParentLanes :step="$clicks" />

<!--
- One fiber, `fiber #1`, runs the Timed Poll in `trace 4bf9…4736` without passing a span as an argument.
  - Effect keeps the current span in the fiber's `Context` under `Tracer.ParentSpan`.
  - `Effect.fn` installs its span in `Context` for its body, so `WorkshopRoom.closePoll` and `ResultsSink.deliver` pick up `PollTimer.run` as their parent, and `HttpClient`'s `POST` picks up `deliver`.
  - Forked fibers copy their parent fiber's `Context`, so spans follow concurrency across `Effect.forkChild`, `Effect.all`, and the Durable Object's `state.waitUntil` on the next slide.
- Lecture 2's layer rule pays off here: spans nest by who called, not where a service was built.
  - `PollTimer`'s layer constructor resolved `WorkshopRoom` and `ResultsSink` once at build time, while their methods run in the caller's fiber.
- [click] A second lane, `fiber #7 · worker`, appears behind a `Queue`, and `ResultsSink.deliver` turns red as `new trace 9c1e…a01f`.
  - Common refactor: delivery can be slow, so you fork a worker fiber with `Effect.forkScoped` when the `ResultsSink` layer builds at startup. The poll's fiber calls `Queue.offer(jobs, results)` and moves on.
  - The trace breaks at the `Queue` because the queue carries the value only, shown by the red `✕ value only` mark, never the fiber's `Context`.
  - The worker forked at startup, so it has `no span in its Context`. Every `ResultsSink.deliver` starts a new root trace with `parent: none`, leaving you matching timestamps by hand.
  - If the layer happened to build inside a request instead of at startup, it gets worse: every future delivery hangs off that first request forever.
  - The same trap hits `PubSub` and any startup worker fiber, and neither the type checker nor lint catches a missing span.
- [click] The queue flips to green `✓ value + span`, and `ResultsSink.deliver` rejoins `same trace 4bf9…4736` with `parent: run`.
  - The poll's fiber reads `span = yield* Effect.currentSpan` and offers `{ results, span }` onto the queue.
  - The worker takes both out and wraps `deliver(results)` in `Effect.withParentSpan(deliver(results), span)`.
  - The worker fiber's own `Context` still holds no span, yet that call rejoins `PollTimer.run`'s trace on a different fiber.
  - In production code, read the span with `Effect.option(Effect.currentSpan)` because bare `Effect.currentSpan` fails with `NoSuchElementError` if no span is active.
  - Real example in `apps/workshop/src/server/LiveUpdates.ts`: `LiveUpdates.record` captures `Effect.option(Effect.currentSpan)` and stores it with the pending change. `LiveUpdates.flush` picks those spans up later and links to them instead of parenting on them.

→ Here we broke the thread by accident. Next, when you want to break it on purpose.
-->
