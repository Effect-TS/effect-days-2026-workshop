import { assert, describe, it } from "@effect/vitest"
import { PollId } from "@workshop/domain"
import { Effect } from "effect"
import * as TestApp from "./TestApp.ts"

describe("Poll lifecycle", () => {
  it.effect("a Facilitator activates a Poll and Participants see it without results", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const { participant } = yield* makeClient
      yield* participant.join({ payload: { joinCode: TestApp.TEST_JOIN_CODE } })
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])

      const activated = yield* facilitator.activatePoll({
        params: { pollId: poll.id }
      })
      const snapshot = yield* participant.getSnapshot()

      assert.strictEqual(activated.status, "active")
      assert.deepStrictEqual(
        {
          id: snapshot.activePoll?.id,
          question: snapshot.activePoll?.question,
          options: snapshot.activePoll?.options.map((option) => option.label)
        },
        {
          id: poll.id,
          question: "Tabs or spaces?",
          options: ["Tabs", "Spaces"]
        }
      )
      assert.isNull(snapshot.response)
    }))

  it.effect("activating a Poll closes the Active Poll", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const first = yield* TestApp.addPoll(facilitator, "First?", ["Yes", "No"])
      const second = yield* TestApp.addPoll(facilitator, "Second?", [
        "Yes",
        "No"
      ])

      yield* facilitator.activatePoll({ params: { pollId: first.id } })
      yield* facilitator.activatePoll({ params: { pollId: second.id } })

      assert.deepStrictEqual(yield* TestApp.pollStatuses(facilitator), [
        "closed",
        "active"
      ])
    }))

  it.effect("activating the Active Poll again changes nothing", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const { results } = yield* makeClient
      const poll = yield* TestApp.addPoll(facilitator, "Again?", ["Yes", "No"])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      const before = yield* results.getResults({ params: { pollId: poll.id } })

      const again = yield* facilitator.activatePoll({
        params: { pollId: poll.id }
      })
      const after = yield* results.getResults({ params: { pollId: poll.id } })

      assert.strictEqual(again.status, "active")
      assert.strictEqual(after.revision, before.revision)
      assert.deepStrictEqual(yield* TestApp.pollStatuses(facilitator), [
        "active"
      ])
    }))

  it.effect("closing the Active Poll sends Participants back to the waiting screen", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const { participant } = yield* makeClient
      yield* participant.join({ payload: { joinCode: TestApp.TEST_JOIN_CODE } })
      const poll = yield* TestApp.addPoll(facilitator, "Closing?", [
        "Yes",
        "No"
      ])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })

      const closed = yield* facilitator.closePoll({
        params: { pollId: poll.id }
      })
      const snapshot = yield* participant.getSnapshot()

      assert.strictEqual(closed.status, "closed")
      assert.isNull(snapshot.activePoll)
    }))

  it.effect("activating a Closed Poll reopens it", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Reopen?", ["Yes", "No"])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* facilitator.closePoll({ params: { pollId: poll.id } })

      const reopened = yield* facilitator.activatePoll({
        params: { pollId: poll.id }
      })

      assert.strictEqual(reopened.status, "active")
    }))

  it.effect("reopening a Closed Poll keeps its Responses", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Reopen?", ["Yes", "No"])
      const participant = yield* TestApp.makeParticipant(makeClient)
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* participant.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: poll.options[1]!.id }
      })
      yield* facilitator.closePoll({ params: { pollId: poll.id } })

      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      const results = yield* participant.results.getResults({
        params: { pollId: poll.id }
      })
      const snapshot = yield* participant.participant.getSnapshot()

      assert.strictEqual(results.status, "active")
      assert.deepStrictEqual(
        results.options.map((option) => option.count),
        [0, 1]
      )
      assert.deepStrictEqual(TestApp.responseOf(snapshot), {
        pollId: poll.id,
        optionId: poll.options[1]!.id
      })
    }))

  it.effect("activating or closing an unknown Poll fails with PollNotFound", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()

      const activateError = yield* facilitator.activatePoll({
        params: { pollId: PollId.make(999) }
      }).pipe(Effect.flip)
      const closeError = yield* facilitator.closePoll({
        params: { pollId: PollId.make(999) }
      }).pipe(Effect.flip)

      assert.strictEqual(activateError._tag, "PollNotFound")
      assert.strictEqual(closeError._tag, "PollNotFound")
    }))

  it.effect("a Participant can't activate Polls", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const participantClient = yield* makeClient
      yield* participantClient.participant.join({
        payload: { joinCode: TestApp.TEST_JOIN_CODE }
      })
      const poll = yield* TestApp.addPoll(facilitator, "Who decides?", [
        "Me",
        "You"
      ])

      const error = yield* participantClient.facilitator.activatePoll({
        params: { pollId: poll.id }
      }).pipe(Effect.flip)

      assert.strictEqual(error._tag, "Unauthorized")
    }))
})
