import { SqliteClient } from "@effect/sql-sqlite-node"
import { assert, describe, it } from "@effect/vitest"
import {
  Duration,
  Effect,
  Exit,
  Fiber,
  Layer,
  Option,
  Redacted,
  Ref,
  Scope
} from "effect"
import { TestClock } from "effect/testing"
import { WorkflowEngine } from "effect/workflow"
import * as ClusterEngine from "../src/server/ClusterEngine.ts"
import { layer, TimedPoll } from "../src/server/TimedPoll.ts"
import { WorkshopConfig } from "../src/server/WorkshopConfig.ts"
import { WorkshopRoom, WorkshopRoomLayer } from "../src/server/WorkshopRoom.ts"
import {
  DeliveredResults,
  DeliveryAttempts,
  RecordingResultsSink
} from "./RecordingResultsSink.ts"
import { suspended } from "./Suspended.ts"
import { TestWebCrypto } from "./TestWebCrypto.ts"

const TestConfig = Layer.succeed(
  WorkshopConfig,
  WorkshopConfig.of({
    joinCode: Redacted.make("test-join-code"),
    participantCookieKey: Redacted.make("test-participant-cookie-key")
  })
)

// The TimedPoll workflow on the in-memory engine, over the real WorkshopRoom
// and in-memory SQLite, with a recording sink and fixed config.
const TestLayer = (options?: { readonly failFirst: number }) =>
  layer.pipe(
    Layer.provideMerge(WorkflowEngine.layerMemory),
    Layer.provideMerge(TestWebCrypto),
    Layer.provideMerge(RecordingResultsSink(options)),
    Layer.provideMerge(WorkshopRoomLayer),
    Layer.provide(SqliteClient.layer({ filename: ":memory:" })),
    Layer.provide(TestConfig)
  )

// What outlives a restart: SQLite, the room on it, the sink and WebCrypto.
const Edges = Layer.mergeAll(TestWebCrypto, RecordingResultsSink()).pipe(
  Layer.provideMerge(WorkshopRoomLayer),
  Layer.provideMerge(SqliteClient.layer({ filename: ":memory:" })),
  Layer.provide(TestConfig)
)

// What a restart throws away: the engine and the workflow registered on it.
// Built in a scope of its own, as a Durable Object builds it when it wakes.
const startEngine = Effect.gen(function*() {
  const scope = yield* Scope.make()
  const context = yield* Layer.buildWithScope(
    layer.pipe(Layer.provideMerge(ClusterEngine.layer)),
    scope
  )
  return { scope, context }
})

// Polls the run until it completes, moving the clock a second at a time.
// Gives up after a minute, so a run that was lost fails the test.
const finished = Effect.fnUntraced(function*(executionId: string) {
  for (let second = 0; second < 60; second++) {
    const result = yield* TimedPoll.poll(executionId)
    if (Option.isSome(result) && result.value._tag === "Complete") {
      return result.value
    }
    yield* TestClock.adjust("1 second")
  }
  return yield* Effect.die(`TimedPoll ${executionId} never completed`)
})

const addPoll = Effect.gen(function*() {
  const room = yield* WorkshopRoom
  const presentation = yield* room.createPresentation({ title: "Demo" })
  return yield* room.addMultipleChoicePoll({
    presentationId: presentation.id,
    question: "Tabs or spaces?",
    options: ["Tabs", "Spaces"]
  })
})

describe("TimedPoll", () => {
  it.effect("two starts of one timer give one execution", () =>
    Effect.gen(function*() {
      const delivered = yield* DeliveredResults
      const poll = yield* addPoll
      const payload = {
        pollId: poll.id,
        duration: Duration.seconds(60),
        startedAt: 0
      }

      // The execution id comes from the Poll and the start, not the duration.
      assert.strictEqual(
        yield* TimedPoll.executionId(payload),
        yield* TimedPoll.executionId({ ...payload, duration: Duration.zero })
      )
      // A later start on the same Poll is a run of its own.
      assert.notStrictEqual(
        yield* TimedPoll.executionId(payload),
        yield* TimedPoll.executionId({ ...payload, startedAt: 1 })
      )

      const first = yield* TimedPoll.execute(payload).pipe(Effect.forkChild)
      const second = yield* TimedPoll.execute(payload).pipe(Effect.forkChild)
      yield* suspended(payload)
      yield* TestClock.adjust("60 seconds")

      const snapshot = yield* Fiber.join(first)
      assert.deepStrictEqual(yield* Fiber.join(second), snapshot)
      assert.deepStrictEqual(yield* Ref.get(delivered), [snapshot])
    }).pipe(Effect.provide(TestLayer())))

  it.effect("every delivery attempt carries the same Idempotency-Key", () =>
    Effect.gen(function*() {
      const attempts = yield* DeliveryAttempts
      const poll = yield* addPoll
      const payload = {
        pollId: poll.id,
        duration: Duration.seconds(60),
        startedAt: 0
      }

      const fiber = yield* TimedPoll.execute(payload).pipe(Effect.forkChild)
      yield* suspended(payload)
      yield* TestClock.adjust("2 minutes")
      yield* Fiber.join(fiber)

      const keys = (yield* Ref.get(attempts)).map(
        (attempt) => attempt.idempotencyKey
      )
      assert.strictEqual(keys.length, 3)
      const [key] = keys
      assert.isString(key)
      assert.notStrictEqual(key, "")
      assert.deepStrictEqual(keys, [key, key, key])
    }).pipe(Effect.provide(TestLayer({ failFirst: 2 }))))

  it.effect("a restart mid-wait finishes the run once", () =>
    Effect.gen(function*() {
      const delivered = yield* DeliveredResults
      const room = yield* WorkshopRoom
      const poll = yield* addPoll
      const payload = {
        pollId: poll.id,
        duration: Duration.seconds(60),
        startedAt: 0
      }
      const executionId = yield* TimedPoll.executionId(payload)

      // The first engine starts the run and is thrown away mid-wait.
      const first = yield* startEngine
      yield* TimedPoll.execute(payload, { discard: true }).pipe(
        Effect.provide(first.context)
      )
      yield* suspended(payload).pipe(Effect.provide(first.context))
      yield* Scope.close(first.scope, Exit.void)

      // The time limit passes while no engine is running.
      yield* TestClock.adjust("60 seconds")

      // A new engine over the same SQLite picks the run up and finishes it.
      const second = yield* startEngine
      yield* finished(executionId).pipe(Effect.provide(second.context))

      const results = yield* room.getResults(poll.id)
      assert.strictEqual(results.status, "closed")
      assert.strictEqual((yield* Ref.get(delivered)).length, 1)
      yield* Scope.close(second.scope, Exit.void)
    }).pipe(Effect.provide(Edges)))
})
