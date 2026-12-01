import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { BATCH_WINDOW } from "../src/server/LiveUpdates.ts"
import * as TestApp from "./TestApp.ts"

describe("Live updates", () => {
  it.effect("a Participant's socket gets the Participant snapshot on connect", () =>
    Effect.gen(function* () {
      const { makeClient, makeFacilitatorClient, openSocket } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", ["Tabs", "Spaces"])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })

      const socket = yield* openSocket(ada, "/api/live/participant")
      const [message] = yield* socket.messages

      assert.strictEqual(message?._tag, "ParticipantSnapshot")
      assert.strictEqual(message?._tag === "ParticipantSnapshot" && message.snapshot.activePoll?.id, poll.id)
    })
  )

  it.effect("every Participant's socket gets the new Active Poll after the Facilitator activates it", () =>
    Effect.gen(function* () {
      const { makeClient, makeFacilitatorClient, openSocket } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const grace = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", ["Tabs", "Spaces"])
      const adaSocket = yield* openSocket(ada, "/api/live/participant")
      const graceSocket = yield* openSocket(grace, "/api/live/participant")

      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* settle

      for (const socket of [adaSocket, graceSocket]) {
        const latest = participantSnapshots(yield* socket.messages)
        assert.deepStrictEqual(
          latest.map((snapshot) => snapshot.activePoll?.id ?? null),
          [null, poll.id]
        )
        assert.isAbove(latest[1]!.revision, latest[0]!.revision)
      }
    })
  )

  it.effect("a Participant's socket gets their own Response but nothing about anyone else's", () =>
    Effect.gen(function* () {
      const { makeClient, makeFacilitatorClient, openSocket } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const grace = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", ["Tabs", "Spaces"])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* settle
      const adaSocket = yield* openSocket(ada, "/api/live/participant")
      const graceSocket = yield* openSocket(grace, "/api/live/participant")
      const [tabs] = poll.options

      yield* grace.participant.respond({ params: { pollId: poll.id }, payload: { optionId: tabs!.id } })
      yield* settle

      assert.strictEqual((yield* adaSocket.messages).length, 1)
      assert.deepStrictEqual(participantSnapshots(yield* graceSocket.messages).map(TestApp.responseOf), [
        null,
        { pollId: poll.id, optionId: tabs!.id }
      ])
    })
  )

  it.effect("a results socket gets Responses batched into one snapshot per window", () =>
    Effect.gen(function* () {
      const { makeClient, makeFacilitatorClient, openSocket } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", ["Tabs", "Spaces"])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* settle
      const viewer = yield* makeClient
      const socket = yield* openSocket(viewer, `/api/live/polls/${poll.id}`)

      for (let i = 0; i < 3; i++) {
        const participant = yield* TestApp.makeParticipant(makeClient)
        yield* participant.participant.respond({
          params: { pollId: poll.id },
          payload: { optionId: poll.options[0]!.id }
        })
      }
      yield* Effect.yieldNow
      const beforeWindow = resultsTotals(yield* socket.messages)
      yield* settle

      assert.deepStrictEqual(beforeWindow, [0])
      assert.deepStrictEqual(resultsTotals(yield* socket.messages), [0, 3])
    })
  )

  it.effect("a Presenter View socket follows the Active Poll's results within its Presentation", () =>
    Effect.gen(function* () {
      const { makeClient, makeFacilitatorClient, openSocket } = yield* TestApp.makeApp
      const facilitatorClient = yield* makeFacilitatorClient()
      const { facilitator } = facilitatorClient
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", ["Tabs", "Spaces"])
      const socket = yield* openSocket(facilitatorClient, `/api/live/presentations/${poll.presentationId}`)

      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* settle
      yield* ada.participant.respond({ params: { pollId: poll.id }, payload: { optionId: poll.options[1]!.id } })
      yield* settle

      assert.deepStrictEqual(
        (yield* socket.messages).map((message) =>
          message._tag === "PresenterSnapshot"
            ? message.snapshot.activePoll && {
                pollId: message.snapshot.activePoll.pollId,
                total: message.snapshot.activePoll.total
              }
            : message._tag
        ),
        [null, { pollId: poll.id, total: 0 }, { pollId: poll.id, total: 1 }]
      )
    })
  )

  it.effect("revealing Hidden Results reaches results and Presenter View sockets but not Participants", () =>
    Effect.gen(function* () {
      const { makeClient, makeFacilitatorClient, openSocket } = yield* TestApp.makeApp
      const facilitatorClient = yield* makeFacilitatorClient()
      const { facilitator } = facilitatorClient
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", ["Tabs", "Spaces"])
      yield* facilitator.setHiddenResults({ params: { pollId: poll.id }, payload: { hiddenResults: true } })
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* ada.participant.respond({ params: { pollId: poll.id }, payload: { optionId: poll.options[0]!.id } })
      yield* settle
      const resultsSocket = yield* openSocket(yield* makeClient, `/api/live/polls/${poll.id}`)
      const presenterSocket = yield* openSocket(facilitatorClient, `/api/live/presentations/${poll.presentationId}`)
      const adaSocket = yield* openSocket(ada, "/api/live/participant")

      yield* facilitator.revealResults({ params: { pollId: poll.id } })
      yield* settle

      const shown = (results: {
        readonly hidden: boolean
        readonly options: ReadonlyArray<{ readonly count?: number }>
      }) => ({
        hidden: results.hidden,
        counts: results.options.map((option) => option.count ?? null)
      })
      const before = { hidden: true, counts: [null, null] }
      const after = { hidden: false, counts: [1, 0] }
      assert.deepStrictEqual(
        (yield* resultsSocket.messages).flatMap((m) => (m._tag === "ResultsSnapshot" ? [shown(m.snapshot)] : [])),
        [before, after]
      )
      assert.deepStrictEqual(
        (yield* presenterSocket.messages).flatMap((m) =>
          m._tag === "PresenterSnapshot" && m.snapshot.activePoll ? [shown(m.snapshot.activePoll)] : []
        ),
        [before, after]
      )
      assert.strictEqual((yield* adaSocket.messages).length, 1)
    })
  )

  it.effect("sockets are refused without the right identity or for something that doesn't exist", () =>
    Effect.gen(function* () {
      const { makeClient, makeFacilitatorClient, openSocket } = yield* TestApp.makeApp
      const facilitatorClient = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitatorClient.facilitator, "Tabs or spaces?", ["Tabs", "Spaces"])
      const stranger = yield* makeClient
      const ada = yield* TestApp.makeParticipant(makeClient)

      const refused = (client: TestApp.ApiClient, path: string) =>
        openSocket(client, path).pipe(
          Effect.flip,
          Effect.map((error) => error.status)
        )

      assert.strictEqual(yield* refused(stranger, "/api/live/participant"), 401)
      assert.strictEqual(yield* refused(ada, `/api/live/presentations/${poll.presentationId}`), 401)
      assert.strictEqual(yield* refused(stranger, "/api/live/polls/999"), 404)
      assert.strictEqual(yield* refused(facilitatorClient, "/api/live/presentations/999"), 404)
    })
  )

  it.effect("clearing the Active Poll's Responses reaches its results view and every Participant", () =>
    Effect.gen(function* () {
      const { makeClient, makeFacilitatorClient, openSocket } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", ["Tabs", "Spaces"])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* ada.participant.respond({ params: { pollId: poll.id }, payload: { optionId: poll.options[0]!.id } })
      yield* settle
      const adaSocket = yield* openSocket(ada, "/api/live/participant")
      const resultsSocket = yield* openSocket(yield* makeClient, `/api/live/polls/${poll.id}`)

      yield* facilitator.clearResponses({ params: { pollId: poll.id } })
      yield* settle

      assert.deepStrictEqual(resultsTotals(yield* resultsSocket.messages), [1, 0])
      assert.deepStrictEqual(participantSnapshots(yield* adaSocket.messages).map(TestApp.responseOf), [
        { pollId: poll.id, optionId: poll.options[0]!.id },
        null
      ])
    })
  )

  it.effect("editing or deleting the Active Poll reaches every Participant", () =>
    Effect.gen(function* () {
      const { makeClient, makeFacilitatorClient, openSocket } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", ["Tabs", "Spaces"])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* settle
      const adaSocket = yield* openSocket(ada, "/api/live/participant")

      yield* facilitator.editPoll({
        params: { pollId: poll.id },
        payload: { question: "Tabs or spaces, really?", options: ["Tabs", "Spaces"] }
      })
      yield* settle
      yield* facilitator.deletePoll({ params: { pollId: poll.id } })
      yield* settle

      assert.deepStrictEqual(
        participantSnapshots(yield* adaSocket.messages).map((snapshot) => snapshot.activePoll?.question ?? null),
        ["Tabs or spaces?", "Tabs or spaces, really?", null]
      )
    })
  )

  it.effect("deleting the Presentation holding the Active Poll sends Participants to the waiting screen", () =>
    Effect.gen(function* () {
      const { makeClient, makeFacilitatorClient, openSocket } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", ["Tabs", "Spaces"])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* settle
      const adaSocket = yield* openSocket(ada, "/api/live/participant")

      yield* facilitator.deletePresentation({ params: { presentationId: poll.presentationId } })
      yield* settle

      assert.deepStrictEqual(
        participantSnapshots(yield* adaSocket.messages).map((snapshot) => snapshot.activePoll?.id ?? null),
        [poll.id, null]
      )
    })
  )
})

/** Lets the broadcaster see the change, then runs one batch window. */
const settle = Effect.gen(function* () {
  yield* Effect.yieldNow
  yield* TestClock.adjust(BATCH_WINDOW)
})

const participantSnapshots = (messages: ReadonlyArray<TestApp.LiveMessage>) =>
  messages.flatMap((message) => (message._tag === "ParticipantSnapshot" ? [message.snapshot] : []))

const resultsTotals = (messages: ReadonlyArray<TestApp.LiveMessage>) =>
  messages.flatMap((message) => (message._tag === "ResultsSnapshot" ? [message.snapshot.total] : []))
