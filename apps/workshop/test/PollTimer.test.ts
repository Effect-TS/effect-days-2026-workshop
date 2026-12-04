import { SqliteClient } from "@effect/sql-sqlite-node"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Fiber, Layer, Redacted, Ref } from "effect"
import { TestClock } from "effect/testing"
import * as PollTimer from "../src/server/PollTimer.ts"
import { WorkshopConfig } from "../src/server/WorkshopConfig.ts"
import { WorkshopRoom, WorkshopRoomLayer } from "../src/server/WorkshopRoom.ts"
import {
  DeliveredResults,
  RecordingResultsSink
} from "./RecordingResultsSink.ts"

// The real PollTimer and WorkshopRoom over in-memory SQLite. Only the edges
// are swapped: the sink records deliveries, and config is fixed.
const TestLayer = (options?: { readonly failFirst: number }) =>
  PollTimer.layer.pipe(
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

describe("PollTimer", () => {
  // Step 1: make this test pass.
  it.effect("closes the Poll when the time limit passes", () =>
    Effect.gen(function*() {
      const timer = yield* PollTimer.PollTimer
      const room = yield* WorkshopRoom
      const delivered = yield* DeliveredResults
      const poll = yield* addPoll

      const fiber = yield* timer.run({
        pollId: poll.id,
        duration: "60 seconds"
      }).pipe(Effect.forkChild)

      yield* TestClock.adjust("59 seconds")
      assert.strictEqual((yield* room.getResults(poll.id)).status, "active")

      yield* TestClock.adjust("1 second")
      const snapshot = yield* Fiber.join(fiber)
      assert.strictEqual(snapshot.status, "closed")
      assert.strictEqual((yield* Ref.get(delivered)).length, 1)
    }).pipe(Effect.provide(TestLayer())))

  // Step 3: write these. DeliveredResults holds what the sink received;
  // RecordingResultsSink({ failFirst }) makes it fail.
  it.todo("delivers the final results to the sink when the Poll closes")
  it.todo("delivers nothing before the time limit passes")
  it.todo("fails with PollNotFound when the Poll doesn't exist")
  it.todo("retries a failing sink and delivers the results exactly once")
  it.todo("fails with ResultsDeliveryFailed when the sink never recovers")
})
