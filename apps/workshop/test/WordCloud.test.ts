import { assert, describe, it } from "@effect/vitest"
import { PollOptionId } from "@workshop/domain"
import { Effect } from "effect"
import * as TestApp from "./TestApp.ts"

describe("Word Cloud Polls", () => {
  it.effect("a Facilitator adds a Word Cloud Poll with a question", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const presentation = yield* facilitator.createPresentation({
        payload: { title: "Effect Days" }
      })

      const poll = yield* facilitator.addWordCloudPoll({
        params: { presentationId: presentation.id },
        payload: { question: "  One word for Effect?  " }
      })
      const [listed] = yield* facilitator.listPresentations()

      assert.strictEqual(poll.kind, "wordCloud")
      assert.strictEqual(poll.question, "One word for Effect?")
      assert.deepStrictEqual(poll.options, [])
      assert.deepStrictEqual(
        listed!.polls.map((p) => ({ id: p.id, kind: p.kind })),
        [{ id: poll.id, kind: "wordCloud" }]
      )
    }))

  it.effect("entries are normalised, so \"Effect \" and \"effect\" count together", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* addWordCloudPoll(facilitator, "One word for Effect?")
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      const ada = yield* TestApp.makeParticipant(makeClient)
      const grace = yield* TestApp.makeParticipant(makeClient)
      const alan = yield* TestApp.makeParticipant(makeClient)

      const adaSnapshot = yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { text: "Effect " }
      })
      yield* grace.participant.respond({
        params: { pollId: poll.id },
        payload: { text: "effect" }
      })
      yield* alan.participant.respond({
        params: { pollId: poll.id },
        payload: { text: "  Type \t  SAFE " }
      })
      const results = yield* ada.results.getResults({
        params: { pollId: poll.id }
      })

      assert.deepStrictEqual(TestApp.responseOf(adaSnapshot), {
        pollId: poll.id,
        text: "effect"
      })
      assert.deepStrictEqual(TestApp.entriesOf(results), [
        { text: "effect", count: 2 },
        { text: "type safe", count: 1 }
      ])
      assert.strictEqual(results.total, 3)
    }))

  it.effect("an entry must be 1 to 40 characters once normalised", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* addWordCloudPoll(facilitator, "One word for Effect?")
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      const ada = yield* TestApp.makeParticipant(makeClient)
      const respond = (text: string) =>
        ada.participant.respond({
          params: { pollId: poll.id },
          payload: { text }
        })

      const blank = yield* Effect.flip(respond(" \t "))
      const tooLong = yield* Effect.flip(respond("x".repeat(41)))
      const longest = yield* respond(
        `  ${"y".repeat(20)}    ${"z".repeat(19)}  `
      )

      assert.strictEqual(blank._tag, "InvalidResponse")
      assert.deepStrictEqual(TestApp.reasonOf(blank), {
        _tag: "EntryLength",
        max: 40
      })
      assert.strictEqual(tooLong._tag, "InvalidResponse")
      assert.deepStrictEqual(TestApp.reasonOf(tooLong), {
        _tag: "EntryLength",
        max: 40
      })
      assert.deepStrictEqual(TestApp.responseOf(longest), {
        pollId: poll.id,
        text: `${"y".repeat(20)} ${"z".repeat(19)}`
      })
    }))

  it.effect("a Participant edits their entry while the Poll is active, but not after it closes", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* addWordCloudPoll(facilitator, "One word for Effect?")
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      const ada = yield* TestApp.makeParticipant(makeClient)
      const respond = (text: string) =>
        ada.participant.respond({
          params: { pollId: poll.id },
          payload: { text }
        })

      yield* respond("efect")
      const edited = yield* respond("Effect")
      const results = yield* ada.results.getResults({
        params: { pollId: poll.id }
      })
      yield* facilitator.closePoll({ params: { pollId: poll.id } })
      const afterClose = yield* Effect.flip(respond("typed"))

      assert.deepStrictEqual(TestApp.responseOf(edited), {
        pollId: poll.id,
        text: "effect"
      })
      assert.deepStrictEqual(TestApp.entriesOf(results), [{
        text: "effect",
        count: 1
      }])
      assert.strictEqual(results.total, 1)
      assert.strictEqual(afterClose._tag, "PollNotActive")
    }))

  it.effect("a Word Cloud Poll takes text, not an option id", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* addWordCloudPoll(facilitator, "One word for Effect?")
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      const ada = yield* TestApp.makeParticipant(makeClient)

      const error = yield* Effect.flip(
        ada.participant.respond({
          params: { pollId: poll.id },
          payload: { optionId: PollOptionId.make(1) }
        })
      )

      assert.strictEqual(error._tag, "InvalidResponse")
      assert.deepStrictEqual(TestApp.reasonOf(error), {
        _tag: "WrongResponseKind",
        pollKind: "wordCloud"
      })
    }))

  it.effect("a Facilitator hides an entry, leaving it out of the results", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* addWordCloudPoll(facilitator, "One word for Effect?")
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      const ada = yield* TestApp.makeParticipant(makeClient)
      const grace = yield* TestApp.makeParticipant(makeClient)
      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { text: "rude word" }
      })
      yield* grace.participant.respond({
        params: { pollId: poll.id },
        payload: { text: "typed" }
      })

      const afterHide = yield* facilitator.hideEntry({
        params: { pollId: poll.id },
        payload: { text: " Rude  Word" }
      })
      const results = yield* ada.results.getResults({
        params: { pollId: poll.id }
      })
      // Giving a hidden entry again doesn't bring it back.
      yield* grace.participant.respond({
        params: { pollId: poll.id },
        payload: { text: "RUDE word" }
      })
      const later = yield* ada.results.getResults({
        params: { pollId: poll.id }
      })

      assert.deepStrictEqual(TestApp.entriesOf(afterHide), [{
        text: "typed",
        count: 1
      }])
      assert.deepStrictEqual(TestApp.entriesOf(results), [{
        text: "typed",
        count: 1
      }])
      assert.deepStrictEqual(TestApp.entriesOf(later), [])
    }))

  it.effect("only a Facilitator can hide an entry", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* addWordCloudPoll(facilitator, "One word for Effect?")
      const ada = yield* TestApp.makeParticipant(makeClient)

      const error = yield* Effect.flip(
        ada.facilitator.hideEntry({
          params: { pollId: poll.id },
          payload: { text: "x" }
        })
      )

      assert.strictEqual(error._tag, "Unauthorized")
    }))

  it.effect("clearing Responses also clears hidden entries", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* addWordCloudPoll(facilitator, "One word for Effect?")
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      const ada = yield* TestApp.makeParticipant(makeClient)
      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { text: "effect" }
      })
      yield* facilitator.hideEntry({
        params: { pollId: poll.id },
        payload: { text: "effect" }
      })

      yield* facilitator.clearResponses({ params: { pollId: poll.id } })
      const cleared = yield* ada.results.getResults({
        params: { pollId: poll.id }
      })
      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { text: "effect" }
      })
      const rerun = yield* ada.results.getResults({
        params: { pollId: poll.id }
      })

      assert.deepStrictEqual(TestApp.entriesOf(cleared), [])
      assert.strictEqual(cleared.total, 0)
      assert.deepStrictEqual(TestApp.entriesOf(rerun), [{
        text: "effect",
        count: 1
      }])
    }))

  for (const deleted of ["the Poll", "its Presentation"] as const) {
    it.effect(`deleting ${deleted} drops its hidden entries, so a new Poll doesn't inherit them`, () =>
      Effect.gen(function*() {
        const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
        const { facilitator } = yield* makeFacilitatorClient()
        const first = yield* addWordCloudPoll(
          facilitator,
          "One word for Effect?"
        )
        yield* facilitator.hideEntry({
          params: { pollId: first.id },
          payload: { text: "effect" }
        })
        if (deleted === "the Poll") {
          yield* facilitator.deletePoll({ params: { pollId: first.id } })
        } else {
          yield* facilitator.deletePresentation({
            params: { presentationId: first.presentationId }
          })
        }

        // SQLite hands the deleted Poll's id to the next one.
        const second = yield* addWordCloudPoll(
          facilitator,
          "One word for Effect?"
        )
        yield* facilitator.activatePoll({ params: { pollId: second.id } })
        const ada = yield* TestApp.makeParticipant(makeClient)
        yield* ada.participant.respond({
          params: { pollId: second.id },
          payload: { text: "effect" }
        })
        const results = yield* ada.results.getResults({
          params: { pollId: second.id }
        })

        assert.strictEqual(second.id, first.id)
        assert.deepStrictEqual(TestApp.entriesOf(results), [{
          text: "effect",
          count: 1
        }])
      }))
  }

  it.effect("hiding an entry updates live results views", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* addWordCloudPoll(facilitator, "One word for Effect?")
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      const ada = yield* TestApp.makeParticipant(makeClient)
      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { text: "rude" }
      })
      yield* TestApp.settle
      const viewer = yield* makeClient
      const stream = yield* TestApp.follow(
        viewer.live.poll({ params: { pollId: poll.id } })
      )

      yield* facilitator.hideEntry({
        params: { pollId: poll.id },
        payload: { text: "rude" }
      })
      yield* TestApp.settle

      const entries = (yield* stream.messages).map((message) =>
        TestApp.entriesOf(message.snapshot)
      )
      assert.deepStrictEqual(entries, [[{ text: "rude", count: 1 }], []])
    }))

  it.effect("a Facilitator edits a Word Cloud Poll's question, even with Responses", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* addWordCloudPoll(facilitator, "One word for Effect?")
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      const ada = yield* TestApp.makeParticipant(makeClient)
      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { text: "effect" }
      })

      const edited = yield* facilitator.editPoll({
        params: { pollId: poll.id },
        payload: { question: "One word for Effect v4?", options: [] }
      })
      const withOptions = yield* Effect.flip(
        facilitator.editPoll({
          params: { pollId: poll.id },
          payload: { question: "Q?", options: ["a", "b"] }
        })
      )

      assert.strictEqual(edited.question, "One word for Effect v4?")
      assert.strictEqual(edited.kind, "wordCloud")
      assert.strictEqual(withOptions._tag, "InvalidPoll")
      assert.deepStrictEqual(TestApp.reasonOf(withOptions), {
        _tag: "WordCloudHasOptions"
      })
    }))

  it.effect("Hidden Results leaves out every entry, showing only the total until revealed", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* addWordCloudPoll(facilitator, "One word for Effect?")
      yield* facilitator.setHiddenResults({
        params: { pollId: poll.id },
        payload: { hiddenResults: true }
      })
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      const ada = yield* TestApp.makeParticipant(makeClient)
      const grace = yield* TestApp.makeParticipant(makeClient)
      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { text: "effect" }
      })
      yield* grace.participant.respond({
        params: { pollId: poll.id },
        payload: { text: "rude" }
      })
      const afterHide = yield* facilitator.hideEntry({
        params: { pollId: poll.id },
        payload: { text: "rude" }
      })

      const hidden = yield* ada.results.getResults({
        params: { pollId: poll.id }
      })
      const snapshot = yield* facilitator.getPresenter({
        params: { presentationId: poll.presentationId }
      })
      yield* facilitator.revealResults({ params: { pollId: poll.id } })
      const revealed = yield* ada.results.getResults({
        params: { pollId: poll.id }
      })

      for (const shown of [hidden, snapshot.activePoll!, afterHide]) {
        assert.isTrue(shown.hidden)
        assert.deepStrictEqual(TestApp.entriesOf(shown), [])
        assert.strictEqual(shown.total, 2)
      }
      assert.isFalse(revealed.hidden)
      assert.deepStrictEqual(TestApp.entriesOf(revealed), [{
        text: "effect",
        count: 1
      }])
    }))
})

const addWordCloudPoll = Effect.fnUntraced(
  function*(facilitator: TestApp.ApiClient["facilitator"], question: string) {
    const presentation = yield* facilitator.createPresentation({
      payload: { title: `About: ${question}` }
    })
    return yield* facilitator.addWordCloudPoll({
      params: { presentationId: presentation.id },
      payload: { question }
    })
  }
)
