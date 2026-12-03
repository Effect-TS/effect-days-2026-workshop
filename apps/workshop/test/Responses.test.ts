import { expectedResponse, ResultsOverlay } from "#services"
import { assert, describe, it } from "@effect/vitest"
import type { PollId } from "@workshop/domain"
import { Effect, Option } from "effect"
import { WorkshopChange } from "../src/server/WorkshopRoom.ts"
import * as TestApp from "./TestApp.ts"

describe("Responses to a Multiple Choice Poll", () => {
  it.effect("each Participant has one Response, and the results count them", () =>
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
      const [tabs, spaces] = poll.options

      const adaSnapshot = yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: tabs!.id }
      })
      yield* grace.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: tabs!.id }
      })
      const graceSnapshot = yield* grace.participant.getSnapshot()
      const results = yield* ada.results.getResults({
        params: { pollId: poll.id }
      })

      assert.deepStrictEqual(TestApp.responseOf(adaSnapshot), {
        pollId: poll.id,
        optionId: tabs!.id
      })
      assert.deepStrictEqual(TestApp.responseOf(graceSnapshot), {
        pollId: poll.id,
        optionId: tabs!.id
      })
      assert.deepStrictEqual(
        results.options.map((option) => ({
          label: option.label,
          count: option.count
        })),
        [
          { label: "Tabs", count: 2 },
          { label: "Spaces", count: 0 }
        ]
      )
      assert.strictEqual(results.total, 2)
      assert.strictEqual(results.status, "active")
      assert.strictEqual(results.question, "Tabs or spaces?")
      assert.isDefined(spaces)
    }))

  it.effect("a Participant changes their Response while the Poll is active", () =>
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
      const changed = yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: spaces!.id }
      })
      const results = yield* ada.results.getResults({
        params: { pollId: poll.id }
      })

      assert.deepStrictEqual(TestApp.responseOf(changed), {
        pollId: poll.id,
        optionId: spaces!.id
      })
      assert.deepStrictEqual(
        results.options.map((option) => option.count),
        [0, 1]
      )
      assert.strictEqual(results.total, 1)
    }))

  it.effect("every Response moves the results revision forward", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      const before = yield* ada.results.getResults({
        params: { pollId: poll.id }
      })

      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: poll.options[0]!.id }
      })
      const after = yield* ada.results.getResults({
        params: { pollId: poll.id }
      })

      assert.isAbove(after.revision, before.revision)
    }))

  it.effect("a Response to a Draft Poll is refused", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Too early?", [
        "Yes",
        "No"
      ])

      const error = yield* ada.participant
        .respond({
          params: { pollId: poll.id },
          payload: { optionId: poll.options[0]!.id }
        })
        .pipe(Effect.flip)

      assert.strictEqual(error._tag, "PollNotActive")
    }))

  it.effect("a Response after the Poll closed is refused and the earlier Response stays", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Too late?", [
        "Yes",
        "No"
      ])
      const [yes, no] = poll.options
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: yes!.id }
      })
      yield* facilitator.closePoll({ params: { pollId: poll.id } })

      const error = yield* ada.participant
        .respond({ params: { pollId: poll.id }, payload: { optionId: no!.id } })
        .pipe(Effect.flip)
      const results = yield* ada.results.getResults({
        params: { pollId: poll.id }
      })

      assert.strictEqual(error._tag, "PollNotActive")
      assert.deepStrictEqual(
        results.options.map((option) => option.count),
        [1, 0]
      )
    }))

  it.effect("a Response with another Poll's option is refused", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "This one?", [
        "Yes",
        "No"
      ])
      const other = yield* TestApp.addPoll(facilitator, "Other one?", [
        "Maybe",
        "Never"
      ])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })

      const error = yield* ada.participant
        .respond({
          params: { pollId: poll.id },
          payload: { optionId: other.options[0]!.id }
        })
        .pipe(Effect.flip)

      assert.strictEqual(error._tag, "InvalidResponse")
      assert.deepStrictEqual(TestApp.reasonOf(error), { _tag: "UnknownOption" })
    }))

  it.effect("a device that hasn't joined can't respond", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const stranger = yield* makeClient
      const poll = yield* TestApp.addPoll(facilitator, "Who are you?", [
        "Me",
        "You"
      ])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })

      const error = yield* stranger.participant
        .respond({
          params: { pollId: poll.id },
          payload: { optionId: poll.options[0]!.id }
        })
        .pipe(Effect.flip)

      assert.strictEqual(error._tag, "Unauthorized")
    }))

  it.effect("the Participant snapshot shows only the Response to the Active Poll", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const first = yield* TestApp.addPoll(facilitator, "First?", ["Yes", "No"])
      const second = yield* TestApp.addPoll(facilitator, "Second?", [
        "Yes",
        "No"
      ])
      yield* facilitator.activatePoll({ params: { pollId: first.id } })
      yield* ada.participant.respond({
        params: { pollId: first.id },
        payload: { optionId: first.options[0]!.id }
      })

      yield* facilitator.activatePoll({ params: { pollId: second.id } })
      const onSecond = yield* ada.participant.getSnapshot()
      yield* facilitator.activatePoll({ params: { pollId: first.id } })
      const backOnFirst = yield* ada.participant.getSnapshot()

      assert.strictEqual(onSecond.activePoll?.id, second.id)
      assert.isNull(onSecond.response)
      assert.deepStrictEqual(TestApp.responseOf(backOnFirst), {
        pollId: first.id,
        optionId: first.options[0]!.id
      })
    }))

  it.effect("a vote is not counted twice when another Poll is edited before that vote's snapshot is read", () =>
    Effect.gen(function*() {
      const bump: {
        pollId: PollId | undefined
        options: ReadonlyArray<string>
      } = { pollId: undefined, options: [] }
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeAppWith({
        room: (room) => ({
          ...room,
          onChange: (listener) =>
            room.onChange((change) =>
              Effect.gen(function*() {
                const pollId = bump.pollId
                if (
                  pollId !== undefined &&
                  WorkshopChange.$is("ResponseChanged")(change) &&
                  change.poll.pollId !== pollId
                ) {
                  bump.pollId = undefined
                  yield* room.editPoll({
                    pollId,
                    question: "Edited while a vote commits?",
                    options: bump.options
                  }).pipe(Effect.orDie)
                }

                yield* listener(change)
              })
            )
        })
      })
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      const other = yield* TestApp.addPoll(facilitator, "Light or dark?", [
        "Light",
        "Dark"
      ])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      const before = yield* ada.results.getResults({
        params: { pollId: poll.id }
      })
      const overlay = new ResultsOverlay()
      overlay.received(before)
      const vote = expectedResponse(poll.id, { optionId: poll.options[0]!.id })
      const write = overlay.issue(poll.id, {
        maybeFrom: Option.none(),
        to: vote
      })
      bump.pollId = other.id
      bump.options = other.options.map((option) => option.label)

      const snapshot = yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: poll.options[0]!.id }
      })
      const results = yield* ada.results.getResults({
        params: { pollId: poll.id }
      })
      overlay.received(results)
      overlay.confirm(write, snapshot.revision)
      const view = overlay.view(poll.id)

      assert.deepStrictEqual(
        {
          resultsTotal: results.total,
          shownTotal: Option.isSome(view) ? view.value.total : null,
          snapshotRevision: snapshot.revision,
          resultsRevision: results.revision
        },
        {
          resultsTotal: 1,
          shownTotal: 1,
          snapshotRevision: results.revision,
          resultsRevision: results.revision
        }
      )
    }))
})
