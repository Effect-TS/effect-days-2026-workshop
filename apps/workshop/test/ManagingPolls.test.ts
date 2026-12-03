import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import * as TestApp from "./TestApp.ts"

describe("Managing Polls", () => {
  it.effect("a Facilitator edits a Poll's question and options", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces", [
        "Tabs",
        "Spacse"
      ])

      const edited = yield* facilitator.editPoll({
        params: { pollId: poll.id },
        payload: {
          question: " Tabs or spaces? ",
          options: ["Tabs", "Spaces", "Both"]
        }
      })
      const invalid = yield* facilitator
        .editPoll({
          params: { pollId: poll.id },
          payload: { question: "Tabs or spaces?", options: ["Tabs"] }
        })
        .pipe(Effect.flip)
      const [listed] = yield* facilitator.listPresentations()

      assert.strictEqual(edited.question, "Tabs or spaces?")
      assert.deepStrictEqual(
        edited.options.map((option) => option.label),
        ["Tabs", "Spaces", "Both"]
      )
      assert.strictEqual(edited.options[0]!.id, poll.options[0]!.id)
      assert.strictEqual(invalid._tag, "InvalidPoll")
      assert.deepStrictEqual(TestApp.reasonOf(invalid), {
        _tag: "OptionCount",
        min: 2,
        max: 10
      })
      assert.deepStrictEqual(listed?.polls, [edited])
    }))

  it.effect("a Poll's options are locked once it has Responses, but its question can still change", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces", [
        "Tabs",
        "Spaces"
      ])
      const participant = yield* TestApp.makeParticipant(makeClient)
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* participant.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: poll.options[1]!.id }
      })

      const locked = yield* facilitator
        .editPoll({
          params: { pollId: poll.id },
          payload: { question: "Tabs or spaces", options: ["Tabs", "Both"] }
        })
        .pipe(Effect.flip)
      const edited = yield* facilitator.editPoll({
        params: { pollId: poll.id },
        payload: { question: "Tabs or spaces?", options: ["Tabs", "Spaces"] }
      })
      const results = yield* participant.results.getResults({
        params: { pollId: poll.id }
      })

      assert.strictEqual(locked._tag, "PollHasResponses")
      assert.include(locked.message, "Clear Responses")
      assert.strictEqual(edited.question, "Tabs or spaces?")
      assert.deepStrictEqual(
        results.options.map((option) => [option.label, option.count]),
        [
          ["Tabs", 0],
          ["Spaces", 1]
        ]
      )
    }))

  it.effect("clearing a Poll's Responses removes them and unlocks its options", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Rehearsal?", [
        "Yes",
        "No"
      ])
      const participant = yield* TestApp.makeParticipant(makeClient)
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* participant.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: poll.options[0]!.id }
      })
      const before = yield* participant.results.getResults({
        params: { pollId: poll.id }
      })

      yield* facilitator.clearResponses({ params: { pollId: poll.id } })
      const after = yield* participant.results.getResults({
        params: { pollId: poll.id }
      })
      const snapshot = yield* participant.participant.getSnapshot()
      const edited = yield* facilitator.editPoll({
        params: { pollId: poll.id },
        payload: { question: "Live?", options: ["Yes", "No", "Maybe"] }
      })

      assert.strictEqual(after.total, 0)
      assert.deepStrictEqual(
        after.options.map((option) => option.count),
        [0, 0]
      )
      assert.isAbove(after.revision, before.revision)
      assert.strictEqual(snapshot.response, null)
      assert.deepStrictEqual(
        edited.options.map((option) => option.label),
        ["Yes", "No", "Maybe"]
      )
    }))

  it.effect("a Facilitator deletes a Poll with its Responses", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const first = yield* TestApp.addPoll(facilitator, "Keep me?", [
        "Yes",
        "No"
      ])
      const second = yield* facilitator.addMultipleChoicePoll({
        params: { presentationId: first.presentationId },
        payload: { question: "Drop me?", options: ["Yes", "No"] }
      })
      const participant = yield* TestApp.makeParticipant(makeClient)
      yield* facilitator.activatePoll({ params: { pollId: second.id } })
      yield* participant.participant.respond({
        params: { pollId: second.id },
        payload: { optionId: second.options[0]!.id }
      })

      yield* facilitator.deletePoll({ params: { pollId: second.id } })
      const [listed] = yield* facilitator.listPresentations()
      const results = yield* participant.results.getResults({
        params: { pollId: second.id }
      }).pipe(Effect.flip)
      const snapshot = yield* participant.participant.getSnapshot()
      const again = yield* facilitator.deletePoll({
        params: { pollId: second.id }
      }).pipe(Effect.flip)

      assert.deepStrictEqual(
        listed?.polls.map((poll) => poll.question),
        ["Keep me?"]
      )
      assert.strictEqual(results._tag, "PollNotFound")
      assert.strictEqual(snapshot.activePoll, null)
      assert.strictEqual(again._tag, "PollNotFound")
    }))

  it.effect("a Facilitator reorders the Polls in a Presentation", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const first = yield* TestApp.addPoll(facilitator, "First", ["A", "B"])
      const add = (question: string) =>
        facilitator.addMultipleChoicePoll({
          params: { presentationId: first.presentationId },
          payload: { question, options: ["A", "B"] }
        })
      const second = yield* add("Second")
      const third = yield* add("Third")
      const other = yield* TestApp.addPoll(facilitator, "Elsewhere", ["A", "B"])

      const reordered = yield* facilitator.reorderPolls({
        params: { presentationId: first.presentationId },
        payload: { pollIds: [third.id, first.id, second.id] }
      })
      const missing = yield* facilitator
        .reorderPolls({
          params: { presentationId: first.presentationId },
          payload: { pollIds: [third.id, first.id] }
        })
        .pipe(Effect.flip)
      const foreign = yield* facilitator
        .reorderPolls({
          params: { presentationId: first.presentationId },
          payload: { pollIds: [third.id, first.id, other.id] }
        })
        .pipe(Effect.flip)
      const [listed] = yield* facilitator.listPresentations()
      const appended = yield* add("Fourth")
      const [afterAdd] = yield* facilitator.listPresentations()

      assert.deepStrictEqual(
        reordered.polls.map((poll) => poll.question),
        ["Third", "First", "Second"]
      )
      assert.strictEqual(missing._tag, "InvalidPoll")
      assert.deepStrictEqual(TestApp.reasonOf(missing), {
        _tag: "PollOrderMismatch"
      })
      assert.strictEqual(foreign._tag, "InvalidPoll")
      assert.deepStrictEqual(TestApp.reasonOf(foreign), {
        _tag: "PollOrderMismatch"
      })
      assert.deepStrictEqual(listed?.polls, reordered.polls)
      assert.deepStrictEqual(
        afterAdd?.polls.map((poll) => poll.id),
        [third.id, first.id, second.id, appended.id]
      )
    }))

  it.effect("the Dashboard lists each Poll's status and Response count", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const first = yield* TestApp.addPoll(facilitator, "First", ["A", "B"])
      const add = (question: string) =>
        facilitator.addMultipleChoicePoll({
          params: { presentationId: first.presentationId },
          payload: { question, options: ["A", "B"] }
        })
      const second = yield* add("Second")
      yield* add("Third")
      const alice = yield* TestApp.makeParticipant(makeClient)
      const bob = yield* TestApp.makeParticipant(makeClient)
      yield* facilitator.activatePoll({ params: { pollId: first.id } })
      yield* alice.participant.respond({
        params: { pollId: first.id },
        payload: { optionId: first.options[0]!.id }
      })
      yield* bob.participant.respond({
        params: { pollId: first.id },
        payload: { optionId: first.options[1]!.id }
      })
      yield* facilitator.activatePoll({ params: { pollId: second.id } })
      yield* alice.participant.respond({
        params: { pollId: second.id },
        payload: { optionId: second.options[0]!.id }
      })

      const [listed] = yield* facilitator.listPresentations()

      assert.deepStrictEqual(
        listed?.polls.map((
          poll
        ) => [poll.question, poll.status, poll.responseCount]),
        [
          ["First", "closed", 2],
          ["Second", "active", 1],
          ["Third", "draft", 0]
        ]
      )
    }))
})
