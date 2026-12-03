import { assert, describe, it } from "@effect/vitest"
import type {
  ParticipantSnapshot,
  PresenterSnapshot,
  ResultsSnapshot
} from "@workshop/domain"
import { PollId, PresentationId } from "@workshop/domain"
import { Effect, Stream, type Tracer } from "effect"
import { Attr } from "../src/server/Telemetry.ts"
import * as TestApp from "./TestApp.ts"

describe("Live updates", () => {
  it.effect("a Participant's stream starts with the Participant snapshot", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })

      const stream = yield* TestApp.follow(ada.live.participant())
      const [message] = yield* stream.messages

      assert.strictEqual(message?._tag, "ParticipantSnapshot")
      assert.strictEqual(message?.snapshot.activePoll?.id, poll.id)
    }))

  it.effect("every Participant's stream gets the new Active Poll after the Facilitator activates it", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const grace = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      const adaStream = yield* TestApp.follow(ada.live.participant())
      const graceStream = yield* TestApp.follow(grace.live.participant())

      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* TestApp.settle

      for (const stream of [adaStream, graceStream]) {
        const latest = snapshots(yield* stream.messages)
        assert.deepStrictEqual(
          latest.map((snapshot) => snapshot.activePoll?.id ?? null),
          [null, poll.id]
        )
        assert.isAbove(latest[1]!.revision, latest[0]!.revision)
      }
    }))

  it.effect("a Participant's stream gets their own Response but nothing about anyone else's", () =>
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
      yield* TestApp.settle
      const adaStream = yield* TestApp.follow(ada.live.participant())
      const graceStream = yield* TestApp.follow(grace.live.participant())
      const [tabs] = poll.options

      yield* grace.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: tabs!.id }
      })
      yield* TestApp.settle

      assert.strictEqual((yield* adaStream.messages).length, 1)
      assert.deepStrictEqual(
        snapshots(yield* graceStream.messages).map(TestApp.responseOf),
        [
          null,
          { pollId: poll.id, optionId: tabs!.id }
        ]
      )
    }))

  it.effect("a results stream gets Responses coalesced into one snapshot per batch window", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* TestApp.settle
      const viewer = yield* makeClient
      const stream = yield* TestApp.follow(
        viewer.live.poll({ params: { pollId: poll.id } })
      )

      for (let i = 0; i < 3; i++) {
        const participant = yield* TestApp.makeParticipant(makeClient)
        yield* participant.participant.respond({
          params: { pollId: poll.id },
          payload: { optionId: poll.options[0]!.id }
        })
      }
      yield* Effect.yieldNow
      yield* TestApp.delivered
      const beforeWindow = totals(yield* stream.messages)
      yield* TestApp.settle

      assert.deepStrictEqual(beforeWindow, [0])
      assert.deepStrictEqual(totals(yield* stream.messages), [0, 3])
    }))

  it.effect("a Presenter View stream follows the Active Poll's results within its Presentation", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const facilitatorClient = yield* makeFacilitatorClient()
      const { facilitator } = facilitatorClient
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      const stream = yield* TestApp.follow(
        facilitatorClient.live.presentation({
          params: { presentationId: poll.presentationId }
        })
      )

      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* TestApp.settle
      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: poll.options[1]!.id }
      })
      yield* TestApp.settle

      assert.deepStrictEqual(
        snapshots<PresenterSnapshot>(yield* stream.messages).map(
          (snapshot) =>
            snapshot.activePoll &&
            {
              pollId: snapshot.activePoll.pollId,
              total: snapshot.activePoll.total
            }
        ),
        [null, { pollId: poll.id, total: 0 }, { pollId: poll.id, total: 1 }]
      )
    }))

  it.effect("revealing Hidden Results reaches results and Presenter View streams but not Participants", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const facilitatorClient = yield* makeFacilitatorClient()
      const { facilitator } = facilitatorClient
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      yield* facilitator.setHiddenResults({
        params: { pollId: poll.id },
        payload: { hiddenResults: true }
      })
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: poll.options[0]!.id }
      })
      yield* TestApp.settle
      const resultsStream = yield* TestApp.follow(
        (yield* makeClient).live.poll({ params: { pollId: poll.id } })
      )
      const presenterStream = yield* TestApp.follow(
        facilitatorClient.live.presentation({
          params: { presentationId: poll.presentationId }
        })
      )
      const adaStream = yield* TestApp.follow(ada.live.participant())

      yield* facilitator.revealResults({ params: { pollId: poll.id } })
      yield* TestApp.settle

      const shown = (results: ResultsSnapshot) => ({
        hidden: results.hidden,
        counts: results.options.map((option) => option.count ?? null)
      })
      const before = { hidden: true, counts: [null, null] }
      const after = { hidden: false, counts: [1, 0] }
      assert.deepStrictEqual(
        snapshots<ResultsSnapshot>(yield* resultsStream.messages).map(shown),
        [before, after]
      )
      assert.deepStrictEqual(
        snapshots<PresenterSnapshot>(yield* presenterStream.messages).flatMap((
          snapshot
        ) => snapshot.activePoll ? [shown(snapshot.activePoll)] : []),
        [before, after]
      )
      assert.strictEqual((yield* adaStream.messages).length, 1)
    }))

  it.effect("streams are refused before they start without the right identity or for something missing", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const facilitatorClient = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(
        facilitatorClient.facilitator,
        "Tabs or spaces?",
        ["Tabs", "Spaces"]
      )
      const stranger = yield* makeClient
      const ada = yield* TestApp.makeParticipant(makeClient)
      const refused = <A, E extends { readonly _tag: string }>(
        open: Effect.Effect<A, E>
      ) => Effect.map(Effect.flip(open), (error) => error._tag)

      assert.strictEqual(
        yield* refused(stranger.live.participant()),
        "Unauthorized"
      )
      assert.strictEqual(
        yield* refused(
          ada.live.presentation({
            params: { presentationId: poll.presentationId }
          })
        ),
        "Unauthorized"
      )
      assert.strictEqual(
        yield* refused(
          stranger.live.poll({ params: { pollId: PollId.make(999) } })
        ),
        "PollNotFound"
      )
      assert.strictEqual(
        yield* refused(
          facilitatorClient.live.presentation({
            params: { presentationId: PresentationId.make(999) }
          })
        ),
        "PresentationNotFound"
      )
    }))

  it.effect("refusals are plain HTTP errors, and an accepted stream is Server-Sent Events", () =>
    Effect.gen(function*() {
      const { fetchRaw, makeClient } = yield* TestApp.makeApp
      const ada = yield* TestApp.makeParticipant(makeClient)
      yield* TestApp.follow(ada.live.participant())

      const unauthorized = yield* fetchRaw("/api/live/participant")
      const notFound = yield* fetchRaw("/api/live/polls/999")

      assert.strictEqual(unauthorized.status, 401)
      assert.strictEqual(notFound.status, 404)
      assert.notInclude(
        notFound.headers.get("content-type") ?? "",
        "text/event-stream"
      )
    }))

  it.effect("a reconnecting stream starts again from the current snapshot", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      const viewer = yield* makeClient
      const first = yield* TestApp.follow(
        viewer.live.poll({ params: { pollId: poll.id } })
      )
      yield* first.close
      const ada = yield* TestApp.makeParticipant(makeClient)
      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: poll.options[0]!.id }
      })
      yield* TestApp.settle

      const second = yield* TestApp.follow(
        viewer.live.poll({ params: { pollId: poll.id } })
      )

      assert.deepStrictEqual(totals(yield* first.messages), [0])
      assert.deepStrictEqual(totals(yield* second.messages), [1])
    }))

  it.effect("closing a stream unsubscribes it", () =>
    Effect.gen(function*() {
      const spans: Array<Tracer.NativeSpan> = []
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeAppWith({
        spans
      })
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      const viewer = yield* makeClient
      const kept = yield* TestApp.follow(
        viewer.live.poll({ params: { pollId: poll.id } })
      )
      const stream = yield* viewer.live.poll({ params: { pollId: poll.id } })

      // Reading only the first snapshot closes the stream, as a page navigating away does.
      const [first] = yield* Stream.runCollect(Stream.take(stream, 1))
      yield* TestApp.delivered
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* TestApp.settle

      const flush = spans.findLast((span) => span.name === "LiveStreams.flush")!
      assert.strictEqual(first?.snapshot.total, 0)
      assert.strictEqual(flush.attributes.get(Attr.liveBatchRecipientsPoll), 1)
      assert.strictEqual((yield* kept.messages).length, 2)
    }))

  it.effect("clearing the Active Poll's Responses reaches its results view and every Participant", () =>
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
      yield* TestApp.settle
      const adaStream = yield* TestApp.follow(ada.live.participant())
      const resultsStream = yield* TestApp.follow(
        (yield* makeClient).live.poll({ params: { pollId: poll.id } })
      )

      yield* facilitator.clearResponses({ params: { pollId: poll.id } })
      yield* TestApp.settle

      assert.deepStrictEqual(totals(yield* resultsStream.messages), [1, 0])
      assert.deepStrictEqual(
        snapshots<ParticipantSnapshot>(yield* adaStream.messages).map(
          TestApp.responseOf
        ),
        [
          { pollId: poll.id, optionId: poll.options[0]!.id },
          null
        ]
      )
    }))

  it.effect("editing or deleting the Active Poll reaches every Participant", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* TestApp.settle
      const adaStream = yield* TestApp.follow(ada.live.participant())

      yield* facilitator.editPoll({
        params: { pollId: poll.id },
        payload: {
          question: "Tabs or spaces, really?",
          options: ["Tabs", "Spaces"]
        }
      })
      yield* TestApp.settle
      yield* facilitator.deletePoll({ params: { pollId: poll.id } })
      yield* TestApp.settle

      assert.deepStrictEqual(
        snapshots<ParticipantSnapshot>(yield* adaStream.messages).map(
          (snapshot) => snapshot.activePoll?.question ?? null
        ),
        ["Tabs or spaces?", "Tabs or spaces, really?", null]
      )
    }))

  it.effect("deleting the Presentation holding the Active Poll sends Participants to the waiting screen", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* TestApp.settle
      const adaStream = yield* TestApp.follow(ada.live.participant())

      yield* facilitator.deletePresentation({
        params: { presentationId: poll.presentationId }
      })
      yield* TestApp.settle

      assert.deepStrictEqual(
        snapshots<ParticipantSnapshot>(yield* adaStream.messages).map((
          snapshot
        ) => snapshot.activePoll?.id ?? null),
        [poll.id, null]
      )
    }))
})

const snapshots = <S>(messages: ReadonlyArray<{ readonly snapshot: S }>) =>
  messages.map((message) => message.snapshot)

const totals = (
  messages: ReadonlyArray<{ readonly snapshot: ResultsSnapshot }>
) => messages.map((message) => message.snapshot.total)
