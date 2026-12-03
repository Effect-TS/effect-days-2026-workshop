import { assert, describe, it } from "@effect/vitest"
import { PresentationId } from "@workshop/domain"
import { Effect } from "effect"
import * as TestApp from "./TestApp.ts"

describe("Presenter View", () => {
  it.effect("starts on the join screen with the Join Code when no Poll of the Presentation is active", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])

      const presenter = yield* facilitator.getPresenter({
        params: { presentationId: poll.presentationId }
      })

      assert.strictEqual(presenter.joinCode, TestApp.TEST_JOIN_CODE)
      assert.strictEqual(presenter.presentationId, poll.presentationId)
      assert.isNull(presenter.activePoll)
    }))

  it.effect("shows the Active Poll's counts and total once Participants respond", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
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

      const snapshot = yield* facilitator.getPresenter({
        params: { presentationId: poll.presentationId }
      })

      assert.strictEqual(snapshot.activePoll?.pollId, poll.id)
      assert.deepStrictEqual(
        snapshot.activePoll?.options.map((
          option
        ) => [option.label, option.count]),
        [
          ["Tabs", 1],
          ["Spaces", 2]
        ]
      )
      assert.strictEqual(snapshot.activePoll?.total, 3)
    }))

  it.effect("stays on the join screen while the Active Poll belongs to another Presentation", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const shown = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      const elsewhere = yield* TestApp.addPoll(facilitator, "Vim or Emacs?", [
        "Vim",
        "Emacs"
      ])
      yield* facilitator.activatePoll({ params: { pollId: elsewhere.id } })

      const snapshot = yield* facilitator.getPresenter({
        params: { presentationId: shown.presentationId }
      })

      assert.isNull(snapshot.activePoll)
    }))

  it.effect("returns to the join screen when the Active Poll is closed", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })

      yield* facilitator.closePoll({ params: { pollId: poll.id } })
      const snapshot = yield* facilitator.getPresenter({
        params: { presentationId: poll.presentationId }
      })

      assert.isNull(snapshot.activePoll)
    }))

  it.effect("is for Facilitators only", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      const ada = yield* TestApp.makeParticipant(makeClient)

      const error = yield* ada.facilitator
        .getPresenter({ params: { presentationId: poll.presentationId } })
        .pipe(Effect.flip)

      assert.strictEqual(error._tag, "Unauthorized")
    }))

  it.effect("an unknown Presentation has no Presenter View", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()

      const error = yield* facilitator
        .getPresenter({ params: { presentationId: PresentationId.make(999) } })
        .pipe(Effect.flip)

      assert.strictEqual(error._tag, "PresentationNotFound")
    }))
})
