import { assert, describe, it } from "@effect/vitest"
import { PollId } from "@workshop/domain"
import { Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import * as ClusterEngine from "../src/server/ClusterEngine.ts"
import * as DevWebhook from "../src/server/DevWebhook.ts"
import * as Telemetry from "../src/server/Telemetry.ts"
import * as TestApp from "./TestApp.ts"

const statusOf = (client: TestApp.ApiClient, pollId: PollId) =>
  Effect.map(
    client.results.getResults({ params: { pollId } }),
    (results) => results.status
  )

describe("Timed Polls", () => {
  it.effect("a Facilitator starts a Timed Poll, which closes when its time runs out", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const client = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(client.facilitator, "Tabs?", [
        "Tabs",
        "Spaces"
      ])

      yield* client.facilitator.startTimedPoll({
        params: { pollId: poll.id },
        payload: { seconds: 60 }
      })
      // The run starts on the real event loop: let it reach its time limit.
      yield* TestApp.delivered
      yield* TestClock.adjust("59 seconds")
      assert.strictEqual(yield* statusOf(client, poll.id), "active")

      yield* TestClock.adjust("1 second")
      yield* TestApp.delivered
      assert.strictEqual(yield* statusOf(client, poll.id), "closed")
    }))

  it.effect("starting a Timed Poll on a missing Poll is a 404", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const client = yield* makeFacilitatorClient()

      const error = yield* client.facilitator.startTimedPoll({
        params: { pollId: PollId.make(999) },
        payload: { seconds: 60 }
      }).pipe(Effect.flip)

      assert.strictEqual(error._tag, "PollNotFound")
    }))

  it.effect("only a Facilitator can start a Timed Poll", () =>
    Effect.gen(function*() {
      const { fetchRaw } = yield* TestApp.makeApp

      const response = yield* fetchRaw("/api/facilitator/polls/1/timer", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ seconds: 60 })
      })

      assert.strictEqual(response.status, 401)
    }))
})

describe("Dev routes", () => {
  it.effect("are not served outside alchemy dev", () =>
    Effect.gen(function*() {
      const { fetchRaw } = yield* TestApp.makeApp

      const evict = yield* fetchRaw("/api/dev/evict", { method: "POST" })

      assert.strictEqual(evict.status, 404)
    }))

  it.effect("evicting keeps a running Timed Poll, which closes on time", () =>
    Effect.gen(function*() {
      // Evicting rebuilds the engine, as a Durable Object rebuilds its
      // services when it wakes. Only a persisted engine still has the run.
      const { makeFacilitatorClient } = yield* TestApp.makeAppWith({
        dev: true,
        workflowEngine: ClusterEngine.layer
      })
      const client = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(client.facilitator, "Tabs?", [
        "Tabs",
        "Spaces"
      ])

      yield* client.facilitator.startTimedPoll({
        params: { pollId: poll.id },
        payload: { seconds: 60 }
      })
      // The run starts on the real event loop: let it reach its time limit.
      yield* TestApp.delivered
      yield* TestClock.adjust("30 seconds")
      yield* client.dev.evict()
      yield* TestClock.adjust("30 seconds")
      yield* TestApp.delivered

      assert.strictEqual(yield* statusOf(client, poll.id), "closed")
    }))

  it.effect("the webhook receiver counts each delivery and answers slowly when cold", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeAppWith({
        dev: true
      })
      const client = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(client.facilitator, "Tabs?", [
        "Tabs",
        "Spaces"
      ])
      const results = yield* client.results.getResults({
        params: { pollId: poll.id }
      })
      const receive = client.dev.receiveWebhook({
        headers: {},
        payload: results
      })
      // `Telemetry.value` reads the series `Telemetry.count` writes. The
      // registry is shared across tests, so compare before and after.
      const before = yield* Telemetry.value(Telemetry.webhookReceived)

      const cold = yield* Effect.forkChild(receive)
      yield* TestApp.delivered
      assert.isUndefined(cold.pollUnsafe())
      yield* TestClock.adjust(DevWebhook.COLD_START)
      yield* Fiber.join(cold)

      // Warm now: the next delivery is answered at once.
      yield* receive

      const after = yield* Telemetry.value(Telemetry.webhookReceived)
      assert.strictEqual(after.count - before.count, 2)
    }))

  it.effect("the webhook receiver stores a repeated Idempotency-Key once", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeAppWith({
        dev: true
      })
      const client = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(client.facilitator, "Tabs?", [
        "Tabs",
        "Spaces"
      ])
      const results = yield* client.results.getResults({
        params: { pollId: poll.id }
      })
      const receive = client.dev.receiveWebhook({
        headers: { "idempotency-key": `key-${poll.id}` },
        payload: results
      })
      const before = yield* Telemetry.value(Telemetry.webhookReceived)

      // The first delivery is cold; let it answer before the retry.
      const first = yield* Effect.forkChild(receive)
      yield* TestApp.delivered
      yield* TestClock.adjust(DevWebhook.COLD_START)
      yield* Fiber.join(first)
      yield* receive

      const after = yield* Telemetry.value(Telemetry.webhookReceived)
      assert.strictEqual(after.count - before.count, 1)
    }))
})
