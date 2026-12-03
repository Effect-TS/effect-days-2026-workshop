import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import * as TestApp from "./TestApp.ts"

describe("Managing Presentations", () => {
  it.effect("a Facilitator renames a Presentation", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const presentation = yield* facilitator.createPresentation({
        payload: { title: "Draft talk" }
      })

      const renamed = yield* facilitator.renamePresentation({
        params: { presentationId: presentation.id },
        payload: { title: "  Effect in production  " }
      })
      const blank = yield* facilitator
        .renamePresentation({
          params: { presentationId: presentation.id },
          payload: { title: " " }
        })
        .pipe(Effect.flip)
      const listed = yield* facilitator.listPresentations()

      assert.strictEqual(renamed.title, "Effect in production")
      assert.strictEqual(blank._tag, "InvalidPresentation")
      assert.deepStrictEqual(
        listed.map((p) => p.title),
        ["Effect in production"]
      )
    }))

  it.effect("deleting a Presentation removes its Polls and their Responses", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const kept = yield* facilitator.createPresentation({
        payload: { title: "Kept" }
      })
      const poll = yield* TestApp.addPoll(facilitator, "Doomed?", ["Yes", "No"])
      const participant = yield* TestApp.makeParticipant(makeClient)
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* participant.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: poll.options[0]!.id }
      })

      yield* facilitator.deletePresentation({
        params: { presentationId: poll.presentationId }
      })
      const listed = yield* facilitator.listPresentations()
      const results = yield* participant.results.getResults({
        params: { pollId: poll.id }
      }).pipe(Effect.flip)
      const snapshot = yield* participant.participant.getSnapshot()
      const again = yield* facilitator
        .deletePresentation({ params: { presentationId: poll.presentationId } })
        .pipe(Effect.flip)

      assert.deepStrictEqual(
        listed.map((p) => p.id),
        [kept.id]
      )
      assert.strictEqual(results._tag, "PollNotFound")
      assert.strictEqual(snapshot.activePoll, null)
      assert.strictEqual(again._tag, "PresentationNotFound")
    }))
})
