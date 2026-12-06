import { SqliteClient } from "@effect/sql-sqlite-node"
import { assert, describe, it } from "@effect/vitest"
import { Duration, Effect, Fiber, Layer, Redacted, Ref } from "effect"
import { TestClock } from "effect/testing"
import { WorkflowEngine } from "effect/workflow"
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

// The TimedPoll workflow on the in-memory engine, over the real WorkshopRoom
// and in-memory SQLite, with a recording sink and fixed config.
const TestLayer = (options?: { readonly failFirst: number }) =>
  layer.pipe(
    Layer.provideMerge(WorkflowEngine.layerMemory),
    Layer.provideMerge(TestWebCrypto),
    Layer.provideMerge(RecordingResultsSink(options)),
    Layer.provideMerge(WorkshopRoomLayer),
    Layer.provide(SqliteClient.layer({ filename: ":memory:" })),
    Layer.provide(Layer.succeed(
      WorkshopConfig,
      WorkshopConfig.of({
        joinCode: Redacted.make("test-join-code"),
        participantCookieKey: Redacted.make("test-participant-cookie-key")
      })
    ))
  )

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
  it.effect("two starts for one Poll give one execution", () =>
    Effect.gen(function*() {
      const delivered = yield* DeliveredResults
      const poll = yield* addPoll
      const payload = { pollId: poll.id, duration: Duration.seconds(60) }

      // The execution id comes from the Poll alone, not the duration.
      assert.strictEqual(
        yield* TimedPoll.executionId(payload),
        yield* TimedPoll.executionId({ ...payload, duration: Duration.zero })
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
      const payload = { pollId: poll.id, duration: Duration.seconds(60) }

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
})
