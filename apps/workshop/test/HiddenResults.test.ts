import { assert, describe, it } from "@effect/vitest"
import type { Poll, ResultsSnapshot } from "@workshop/domain"
import { Effect } from "effect"
import * as TestApp from "./TestApp.ts"

describe("Hidden Results", () => {
  it.effect("a Multiple Choice Poll with Hidden Results shows only the total until revealed", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* answeredPoll(facilitator, makeClient)

      const updated = yield* facilitator.setHiddenResults({
        params: { pollId: poll.id },
        payload: { hiddenResults: true }
      })
      const results = yield* (yield* makeClient).results.getResults({
        params: { pollId: poll.id }
      })

      assert.strictEqual(updated.resultsVisibility, "hidden")
      assert.isTrue(results.hidden)
      assert.deepStrictEqual(counts(results), [
        ["Tabs", null],
        ["Spaces", null]
      ])
      assert.strictEqual(results.total, 3)
    }))

  it.effect("revealing shows every count to every results view", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* answeredPoll(facilitator, makeClient)
      yield* facilitator.setHiddenResults({
        params: { pollId: poll.id },
        payload: { hiddenResults: true }
      })

      const revealed = yield* facilitator.revealResults({
        params: { pollId: poll.id }
      })
      const results = yield* (yield* makeClient).results.getResults({
        params: { pollId: poll.id }
      })
      const snapshot = yield* facilitator.getPresenter({
        params: { presentationId: poll.presentationId }
      })

      assert.strictEqual(revealed.resultsVisibility, "revealed")
      for (const shown of [results, snapshot.activePoll!]) {
        assert.isFalse(shown.hidden)
        assert.deepStrictEqual(counts(shown), [
          ["Tabs", 1],
          ["Spaces", 2]
        ])
        assert.strictEqual(shown.total, 3)
      }
    }))

  it.effect("the Presenter View gets only the total while results are hidden", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* answeredPoll(facilitator, makeClient)
      yield* facilitator.setHiddenResults({
        params: { pollId: poll.id },
        payload: { hiddenResults: true }
      })

      const snapshot = yield* facilitator.getPresenter({
        params: { presentationId: poll.presentationId }
      })

      assert.isTrue(snapshot.activePoll?.hidden)
      assert.deepStrictEqual(counts(snapshot.activePoll), [
        ["Tabs", null],
        ["Spaces", null]
      ])
      assert.strictEqual(snapshot.activePoll?.total, 3)
    }))

  it.effect("turning Hidden Results on again hides results that were revealed", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* answeredPoll(facilitator, makeClient)
      yield* facilitator.setHiddenResults({
        params: { pollId: poll.id },
        payload: { hiddenResults: true }
      })
      yield* facilitator.revealResults({ params: { pollId: poll.id } })

      yield* facilitator.setHiddenResults({
        params: { pollId: poll.id },
        payload: { hiddenResults: false }
      })
      yield* facilitator.setHiddenResults({
        params: { pollId: poll.id },
        payload: { hiddenResults: true }
      })
      const results = yield* facilitator.getPresenter({
        params: { presentationId: poll.presentationId }
      })

      assert.isTrue(results.activePoll?.hidden)
    }))

  it.effect("a Poll without Hidden Results shows its counts and lists as not hidden", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* answeredPoll(facilitator, makeClient)

      const results = yield* (yield* makeClient).results.getResults({
        params: { pollId: poll.id }
      })
      const [presentation] = yield* facilitator.listPresentations()

      assert.isFalse(results.hidden)
      assert.deepStrictEqual(counts(results), [
        ["Tabs", 1],
        ["Spaces", 2]
      ])
      assert.strictEqual(presentation!.polls[0]!.resultsVisibility, "shown")
    }))

  it.effect("revealing results that aren't hidden changes nothing", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* answeredPoll(facilitator, makeClient)

      const revealed = yield* facilitator.revealResults({
        params: { pollId: poll.id }
      })
      yield* facilitator.setHiddenResults({
        params: { pollId: poll.id },
        payload: { hiddenResults: true }
      })
      const results = yield* facilitator.getPresenter({
        params: { presentationId: poll.presentationId }
      })

      assert.strictEqual(revealed.resultsVisibility, "shown")
      assert.strictEqual(revealed.responseCount, 3)
      assert.isTrue(results.activePoll?.hidden)
    }))

  it.effect("only Facilitators can hide or reveal results", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      const ada = yield* TestApp.makeParticipant(makeClient)

      const hide = yield* ada.facilitator
        .setHiddenResults({
          params: { pollId: poll.id },
          payload: { hiddenResults: true }
        })
        .pipe(Effect.flip)
      const reveal = yield* ada.facilitator.revealResults({
        params: { pollId: poll.id }
      }).pipe(Effect.flip)

      assert.strictEqual(hide._tag, "Unauthorized")
      assert.strictEqual(reveal._tag, "Unauthorized")
    }))
})

/** An Active Tabs-or-spaces Poll answered Tabs once and Spaces twice. */
const answeredPoll = Effect.fnUntraced(function*(
  facilitator: TestApp.ApiClient["facilitator"],
  makeClient: Effect.Effect<TestApp.ApiClient>
) {
  const poll: Poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
    "Tabs",
    "Spaces"
  ])
  const [tabs, spaces] = poll.options
  yield* facilitator.activatePoll({ params: { pollId: poll.id } })
  for (const optionId of [tabs!.id, spaces!.id, spaces!.id]) {
    const participant = yield* TestApp.makeParticipant(makeClient)
    yield* participant.participant.respond({
      params: { pollId: poll.id },
      payload: { optionId }
    })
  }

  return poll
})

const counts = (results: ResultsSnapshot) =>
  results.options.map((option) => [option.label, option.count ?? null])
