import { assert, describe, it } from "@effect/vitest"
import type { PresenterSnapshot } from "@workshop/domain"
import { Effect, Fiber, Stream } from "effect"
import * as TestApp from "./TestApp.ts"

describe("Changing the Join Code", () => {
  it.effect("signs every Participant out: their snapshot and Responses are refused until they join again", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      const [tabs] = poll.options

      yield* facilitator.changeJoinCode({
        payload: { joinCode: "second-code" }
      })
      const snapshot = yield* ada.participant.getSnapshot().pipe(Effect.flip)
      const respond = yield* ada.participant
        .respond({
          params: { pollId: poll.id },
          payload: { optionId: tabs!.id }
        })
        .pipe(Effect.flip)
      const results = yield* facilitator.getPresenter({
        params: { presentationId: poll.presentationId }
      })

      assert.strictEqual(snapshot._tag, "Unauthorized")
      assert.strictEqual(respond._tag, "Unauthorized")
      assert.strictEqual(results.activePoll?.total, 0)
    }))

  it.effect("only the new Join Code joins, and joining again keeps the same Participant and their Response", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      const [tabs, spaces] = poll.options
      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: tabs!.id }
      })

      yield* facilitator.changeJoinCode({
        payload: { joinCode: "second-code" }
      })
      const oldCode = yield* ada.participant.join({
        payload: { joinCode: TestApp.TEST_JOIN_CODE }
      }).pipe(Effect.flip)
      yield* ada.participant.join({ payload: { joinCode: "second-code" } })
      const snapshot = yield* ada.participant.getSnapshot()
      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: spaces!.id }
      })
      const results = yield* facilitator.getPresenter({
        params: { presentationId: poll.presentationId }
      })
      const participants = yield* facilitator.listParticipants()

      assert.strictEqual(oldCode._tag, "InvalidJoinCode")
      assert.deepStrictEqual(TestApp.responseOf(snapshot), {
        pollId: poll.id,
        optionId: tabs!.id
      })
      assert.strictEqual(results.activePoll?.total, 1)
      assert.strictEqual(participants.length, 1)
    }))

  it.effect("setting the same Join Code again still signs every Participant out", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)

      yield* facilitator.changeJoinCode({
        payload: { joinCode: TestApp.TEST_JOIN_CODE }
      })
      const refused = yield* ada.participant.getSnapshot().pipe(Effect.flip)
      yield* ada.participant.join({
        payload: { joinCode: TestApp.TEST_JOIN_CODE }
      })
      const snapshot = yield* ada.participant.getSnapshot()

      assert.strictEqual(refused._tag, "Unauthorized")
      assert.isNull(snapshot.activePoll)
    }))

  it.effect("ends every Participant's live stream, and reopening it is refused", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const stream = yield* ada.live.participant()
      const reading = yield* Stream.runCollect(stream).pipe(Effect.forkScoped)
      yield* TestApp.delivered

      yield* facilitator.changeJoinCode({
        payload: { joinCode: "second-code" }
      })
      yield* TestApp.settle
      const received = yield* Fiber.join(reading)
      const reopened = yield* ada.live.participant().pipe(Effect.flip)

      assert.strictEqual(received.length, 1)
      assert.strictEqual(reopened._tag, "Unauthorized")
    }))

  it.effect("every Presenter View shows the new Join Code, live", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const facilitatorClient = yield* makeFacilitatorClient()
      const { facilitator } = facilitatorClient
      const first = yield* facilitator.createPresentation({
        payload: { title: "Morning" }
      })
      const second = yield* facilitator.createPresentation({
        payload: { title: "Afternoon" }
      })
      const before = yield* facilitator.getPresenter({
        params: { presentationId: first.id }
      })
      const firstStream = yield* TestApp.follow(
        facilitatorClient.live.presentation({
          params: { presentationId: first.id }
        })
      )
      const secondStream = yield* TestApp.follow(
        facilitatorClient.live.presentation({
          params: { presentationId: second.id }
        })
      )

      yield* facilitator.changeJoinCode({
        payload: { joinCode: "  second-code  " }
      })
      yield* TestApp.settle
      const after = yield* facilitator.getPresenter({
        params: { presentationId: second.id }
      })

      assert.strictEqual(before.joinCode, TestApp.TEST_JOIN_CODE)
      assert.strictEqual(after.joinCode, "second-code")
      for (const stream of [firstStream, secondStream]) {
        const snapshots: ReadonlyArray<PresenterSnapshot> =
          (yield* stream.messages).map((message) => message.snapshot)
        assert.deepStrictEqual(
          snapshots.map((snapshot) => snapshot.joinCode),
          [TestApp.TEST_JOIN_CODE, "second-code"]
        )
        assert.isAbove(snapshots[1]!.revision, snapshots[0]!.revision)
      }
    }))

  it.effect("a blank Join Code, or one with spaces, is refused and changes nothing", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const presentation = yield* facilitator.createPresentation({
        payload: { title: "Morning" }
      })

      const blank = yield* facilitator.changeJoinCode({
        payload: { joinCode: "   " }
      }).pipe(Effect.flip)
      const spaced = yield* facilitator.changeJoinCode({
        payload: { joinCode: "two words" }
      }).pipe(Effect.flip)
      const presenter = yield* facilitator.getPresenter({
        params: { presentationId: presentation.id }
      })
      const snapshot = yield* ada.participant.getSnapshot()

      assert.strictEqual(blank._tag, "InvalidJoinCode")
      assert.strictEqual(spaced._tag, "InvalidJoinCode")
      assert.strictEqual(presenter.joinCode, TestApp.TEST_JOIN_CODE)
      assert.isNull(snapshot.activePoll)
    }))

  it.effect("only a Facilitator can change the Join Code", () =>
    Effect.gen(function*() {
      const { makeClient } = yield* TestApp.makeApp
      const ada = yield* TestApp.makeParticipant(makeClient)

      const error = yield* ada.facilitator.changeJoinCode({
        payload: { joinCode: "mine-now" }
      }).pipe(Effect.flip)
      const snapshot = yield* ada.participant.getSnapshot()

      assert.strictEqual(error._tag, "Unauthorized")
      assert.isNull(snapshot.activePoll)
    }))
})
