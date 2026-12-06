import { SqliteClient } from "@effect/sql-sqlite-node"
import { assert, describe, it } from "@effect/vitest"
import { PollId } from "@workshop/domain"
import { Effect, Fiber, Layer, Metric, Redacted, Ref } from "effect"
import { TestClock } from "effect/testing"
import { WorkflowEngine } from "effect/workflow"
import * as PollTimer from "../src/server/PollTimer.ts"
import * as Telemetry from "../src/server/Telemetry.ts"
import * as TimedPoll from "../src/server/TimedPoll.ts"
import { WorkshopConfig } from "../src/server/WorkshopConfig.ts"
import { WorkshopRoom, WorkshopRoomLayer } from "../src/server/WorkshopRoom.ts"
import {
  DeliveredResults,
  RecordingResultsSink
} from "./RecordingResultsSink.ts"
import { suspended } from "./Suspended.ts"
import { TestWebCrypto } from "./TestWebCrypto.ts"

// The real PollTimer and WorkshopRoom over in-memory SQLite. Only the edges
// are swapped: the sink records deliveries, SHA-256 answers at once (see
// TestWebCrypto.ts), and config is fixed. Each test gets its own
// MetricRegistry, so it reads only the metrics its run recorded.
const TestLayer = (options?: { readonly failFirst: number }) =>
  Layer.mergeAll(PollTimer.layer, TimedPoll.layer).pipe(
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
    )),
    Layer.provideMerge(
      Layer.sync(Metric.MetricRegistry, (): Metric.MetricRegistry => new Map())
    )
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

      yield* suspended({ pollId: poll.id, duration: "60 seconds" })
      yield* TestClock.adjust("59 seconds")
      assert.strictEqual((yield* room.getResults(poll.id)).status, "active")

      yield* TestClock.adjust("1 second")
      const snapshot = yield* Fiber.join(fiber)
      assert.strictEqual(snapshot.status, "closed")
      assert.strictEqual((yield* Ref.get(delivered)).length, 1)
    }).pipe(Effect.provide(TestLayer())))

  it.effect("delivers the final results to the sink when the Poll closes", () =>
    Effect.gen(function*() {
      const timer = yield* PollTimer.PollTimer
      const delivered = yield* DeliveredResults
      const poll = yield* addPoll

      const fiber = yield* timer.run({
        pollId: poll.id,
        duration: "60 seconds"
      }).pipe(Effect.forkChild)
      yield* suspended({ pollId: poll.id, duration: "60 seconds" })
      yield* TestClock.adjust("60 seconds")
      const snapshot = yield* Fiber.join(fiber)

      assert.deepStrictEqual(yield* Ref.get(delivered), [snapshot])
    }).pipe(Effect.provide(TestLayer())))

  it.effect("delivers nothing before the time limit passes", () =>
    Effect.gen(function*() {
      const timer = yield* PollTimer.PollTimer
      const delivered = yield* DeliveredResults
      const poll = yield* addPoll

      yield* timer.run({ pollId: poll.id, duration: "60 seconds" }).pipe(
        Effect.forkChild
      )
      yield* suspended({ pollId: poll.id, duration: "60 seconds" })
      yield* TestClock.adjust("59 seconds")

      assert.strictEqual((yield* Ref.get(delivered)).length, 0)
    }).pipe(Effect.provide(TestLayer())))

  it.effect("fails with PollNotFound when the Poll doesn't exist", () =>
    Effect.gen(function*() {
      const timer = yield* PollTimer.PollTimer

      const error = yield* timer.run({
        pollId: PollId.make(999),
        duration: "60 seconds"
      }).pipe(Effect.flip)

      assert.strictEqual(error._tag, "PollNotFound")
    }).pipe(Effect.provide(TestLayer())))

  it.effect("retries a failing sink and delivers the results exactly once", () =>
    Effect.gen(function*() {
      const timer = yield* PollTimer.PollTimer
      const delivered = yield* DeliveredResults
      const poll = yield* addPoll

      const fiber = yield* timer.run({
        pollId: poll.id,
        duration: "60 seconds"
      }).pipe(Effect.forkChild)
      yield* suspended({ pollId: poll.id, duration: "60 seconds" })
      yield* TestClock.adjust("2 minutes")
      yield* Fiber.join(fiber)

      assert.strictEqual((yield* Ref.get(delivered)).length, 1)
    }).pipe(Effect.provide(TestLayer({ failFirst: 2 }))))

  it.effect("fails with ResultsDeliveryFailed when the sink never recovers", () =>
    Effect.gen(function*() {
      const timer = yield* PollTimer.PollTimer
      const poll = yield* addPoll

      const fiber = yield* timer.run({
        pollId: poll.id,
        duration: "60 seconds"
      }).pipe(Effect.forkChild)
      yield* suspended({ pollId: poll.id, duration: "60 seconds" })
      yield* TestClock.adjust("10 minutes")
      const error = yield* Fiber.join(fiber).pipe(Effect.flip)

      assert.strictEqual(error._tag, "ResultsDeliveryFailed")
    }).pipe(Effect.provide(TestLayer({ failFirst: 100 }))))

  it.effect("counts a started run that closes in started and closed", () =>
    Effect.gen(function*() {
      yield* runToEnd()

      assert.strictEqual(
        (yield* Telemetry.value(Telemetry.timedPollsStarted)).count,
        1
      )
      assert.strictEqual(
        (yield* Telemetry.value(Telemetry.timedPollsClosed)).count,
        1
      )
      assert.strictEqual(
        (yield* Telemetry.value(Telemetry.timedPollsFailed)).count,
        0
      )
    }).pipe(Effect.provide(TestLayer())))

  it.effect("counts a delivery that succeeds first time with outcome ok", () =>
    Effect.gen(function*() {
      yield* runToEnd()

      assert.deepStrictEqual(yield* deliveries, {
        ok: 1,
        retried: 0,
        failed: 0
      })
    }).pipe(Effect.provide(TestLayer())))

  it.effect("counts a delivery that succeeds after a retry with outcome retried", () =>
    Effect.gen(function*() {
      yield* runToEnd()

      assert.deepStrictEqual(yield* deliveries, {
        ok: 0,
        retried: 1,
        failed: 0
      })
    }).pipe(Effect.provide(TestLayer({ failFirst: 2 }))))

  it.effect("records the duration of every delivery attempt", () =>
    Effect.gen(function*() {
      yield* runToEnd()

      const duration = yield* Telemetry.value(
        Telemetry.timedPollDeliveryDuration
      )
      assert.strictEqual(duration.count, 3)
    }).pipe(Effect.provide(TestLayer({ failFirst: 2 }))))

  it.effect("counts a run whose delivery never succeeds in failed, with outcome failed", () =>
    Effect.gen(function*() {
      yield* Effect.flip(runToEnd())

      assert.strictEqual(
        (yield* Telemetry.value(Telemetry.timedPollsStarted)).count,
        1
      )
      assert.strictEqual(
        (yield* Telemetry.value(Telemetry.timedPollsClosed)).count,
        0
      )
      assert.strictEqual(
        (yield* Telemetry.value(Telemetry.timedPollsFailed)).count,
        1
      )
      assert.deepStrictEqual(yield* deliveries, {
        ok: 0,
        retried: 0,
        failed: 1
      })
    }).pipe(Effect.provide(TestLayer({ failFirst: 100 }))))
})

// Runs a 60-second Timed Poll and moves the clock past it and every retry.
const runToEnd = Effect.fnUntraced(function*() {
  const timer = yield* PollTimer.PollTimer
  const poll = yield* addPoll
  const fiber = yield* timer.run({
    pollId: poll.id,
    duration: "60 seconds"
  }).pipe(Effect.forkChild)
  yield* suspended({ pollId: poll.id, duration: "60 seconds" })
  yield* TestClock.adjust("10 minutes")
  return yield* Fiber.join(fiber)
})

const deliveries = Effect.gen(function*() {
  const count = (outcome: Telemetry.DeliveryOutcome) =>
    Effect.map(
      Telemetry.value(Telemetry.timedPollDeliveries, { outcome }),
      (state) => state.count
    )
  return {
    ok: yield* count("ok"),
    retried: yield* count("retried"),
    failed: yield* count("failed")
  }
})
