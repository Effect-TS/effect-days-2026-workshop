import { assert, describe, it } from "@effect/vitest"
import { ParticipantId } from "@workshop/domain"
import { Effect } from "effect"
import * as TestApp from "./TestApp.ts"

describe("Managing Participants", () => {
  it.effect("a Facilitator lists every Participant who responded, with their Response counts", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const grace = yield* TestApp.makeParticipant(makeClient)
      yield* TestApp.makeParticipant(makeClient)
      const first = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      const second = yield* TestApp.addPoll(facilitator, "Light or dark?", [
        "Light",
        "Dark"
      ])

      yield* facilitator.activatePoll({ params: { pollId: first.id } })
      yield* ada.participant.respond({
        params: { pollId: first.id },
        payload: { optionId: first.options[0]!.id }
      })
      yield* grace.participant.respond({
        params: { pollId: first.id },
        payload: { optionId: first.options[1]!.id }
      })
      yield* facilitator.activatePoll({ params: { pollId: second.id } })
      yield* ada.participant.respond({
        params: { pollId: second.id },
        payload: { optionId: second.options[1]!.id }
      })

      const participants = yield* facilitator.listParticipants()

      // The Participant who joined but never responded isn't known to the server.
      assert.deepStrictEqual(
        participants.map((participant) => participant.responseCount).sort((
          a,
          b
        ) => a - b),
        [1, 2]
      )
    }))

  it.effect("removing a Participant deletes their Responses and refuses new ones", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const grace = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* grace.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: poll.options[1]!.id }
      })
      const [graceListed] = yield* facilitator.listParticipants()
      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: poll.options[0]!.id }
      })

      yield* facilitator.removeParticipant({
        params: { participantId: graceListed!.id }
      })
      const results = yield* ada.results.getResults({
        params: { pollId: poll.id }
      })
      const participants = yield* facilitator.listParticipants()
      const refused = yield* grace.participant
        .respond({
          params: { pollId: poll.id },
          payload: { optionId: poll.options[0]!.id }
        })
        .pipe(Effect.flip)
      // Scanning the QR code again keeps the same Participant, so they stay removed.
      yield* grace.participant.join({
        payload: { joinCode: TestApp.TEST_JOIN_CODE }
      })
      const refusedAgain = yield* grace.participant
        .respond({
          params: { pollId: poll.id },
          payload: { optionId: poll.options[0]!.id }
        })
        .pipe(Effect.flip)
      const stillCounted = yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: poll.options[1]!.id }
      })

      assert.deepStrictEqual(
        results.options.map((option) => [option.label, option.count]),
        [
          ["Tabs", 1],
          ["Spaces", 0]
        ]
      )
      assert.strictEqual(participants.length, 1)
      assert.notStrictEqual(participants[0]!.id, graceListed!.id)
      assert.strictEqual(refused._tag, "ParticipantRemoved")
      assert.strictEqual(refusedAgain._tag, "ParticipantRemoved")
      assert.strictEqual(stillCounted.response?.optionId, poll.options[1]!.id)
    }))

  it.effect("removing a Participant updates the live results", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: poll.options[0]!.id }
      })
      const [listed] = yield* facilitator.listParticipants()
      const stream = yield* TestApp.follow(
        ada.live.poll({ params: { pollId: poll.id } })
      )

      yield* facilitator.removeParticipant({
        params: { participantId: listed!.id }
      })
      yield* TestApp.settle
      const messages = yield* stream.messages

      assert.deepStrictEqual(
        messages.map((message) => message.snapshot.total),
        [1, 0]
      )
    }))

  it.effect("removing a Participant who never responded is harmless", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()

      yield* facilitator.removeParticipant({
        params: { participantId: ParticipantId.make("never-seen") }
      })
      yield* facilitator.removeParticipant({
        params: { participantId: ParticipantId.make("never-seen") }
      })
      const participants = yield* facilitator.listParticipants()

      assert.deepStrictEqual(participants, [])
    }))
})
