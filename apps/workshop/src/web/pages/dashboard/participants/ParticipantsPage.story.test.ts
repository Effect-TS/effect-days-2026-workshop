import { ActionFailure } from "#domain"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { Story } from "effect/ui/testing"
import { evolve } from "effect/ui/UiStruct"
import { now, participantA, participantB } from "../../../testing/Samples.ts"
import {
  ParticipantsPageMessage,
  ParticipantsPageNoDeps,
  RemoveParticipant
} from "./ParticipantsPage.ts"

const offline = ActionFailure.Refused({ message: "You are offline" })

const participants = Effect.gen(function*() {
  const story = yield* Story.make(ParticipantsPageNoDeps, {})

  return story.loaded("participants", [participantA, participantB]).loaded(
    "presentations",
    []
  )
})

describe("ParticipantsPage", () => {
  it.effect("follows the clock, to say how long ago each Participant was active", () =>
    Effect.gen(function*() {
      const story = yield* participants
      assert.deepStrictEqual(story.subscriptions, ["clock"])
      assert.deepStrictEqual(story.model.maybeNow, Option.none())
      story.subscription("clock", ParticipantsPageMessage.TickedClock({ now }))
      assert.deepStrictEqual(story.model.maybeNow, Option.some(now))
    }))

  it.effect("removes a Participant once the Facilitator confirms", () =>
    Effect.gen(function*() {
      const story = yield* participants
      story.send(
        ParticipantsPageMessage.ClickedRemove({
          participantId: participantA.id,
          responseCount: 3
        })
      ).expectNone()
      assert.deepStrictEqual(
        story.model.maybeConfirming,
        Option.some({ participantId: participantA.id, responseCount: 3 })
      )

      story.send(ParticipantsPageMessage.SubmittedRemoveForm())
        .expectExact(RemoveParticipant.make({ participantId: participantA.id }))
      assert.isTrue(Option.isSome(story.model.maybeConfirming))

      story.resolve(
        RemoveParticipant,
        ParticipantsPageMessage.SucceededRemoveParticipant()
      )
      assert.deepStrictEqual(story.model.maybeFailure, Option.none())
      assert.deepStrictEqual(story.model.maybeConfirming, Option.none())
    }))

  it.effect("closes the dialog on a failed removal and shows why until it's dismissed", () =>
    Effect.gen(function*() {
      const story = yield* participants
      story.send(
        ParticipantsPageMessage.ClickedRemove({
          participantId: participantB.id,
          responseCount: 1
        })
      )
        .send(ParticipantsPageMessage.SubmittedRemoveForm())
        .resolve(
          RemoveParticipant,
          ParticipantsPageMessage.FailedRemoveParticipant({ failure: offline })
        )
      assert.deepStrictEqual(story.model.maybeFailure, Option.some(offline))
      assert.deepStrictEqual(story.model.maybeConfirming, Option.none())

      story.send(ParticipantsPageMessage.ClickedDismissError())
      assert.deepStrictEqual(story.model.maybeFailure, Option.none())
    }))

  it.effect("dismisses the last failure when another removal starts, and cancelling removes no one", () =>
    Effect.gen(function*() {
      const story = yield* participants
      story.given(evolve({ maybeFailure: Option.some(offline) }))
        .send(
          ParticipantsPageMessage.ClickedRemove({
            participantId: participantA.id,
            responseCount: 3
          })
        )
      assert.deepStrictEqual(story.model.maybeFailure, Option.none())

      story.send(ParticipantsPageMessage.RequestedCloseRemoveDialog())
        .expectNone()
      assert.deepStrictEqual(story.model.maybeConfirming, Option.none())
    }))

  // Explores every ordering, so it is CPU-bound: allow for a loaded machine.
  it(
    "only runs a removal once a Participant is confirmed, whatever order the clicks and results come in",
    () => {
      const { states } = Story.explore(ParticipantsPageNoDeps, {}, {
        messages: [
          ParticipantsPageMessage.ClickedRemove({
            participantId: participantA.id,
            responseCount: 3
          }),
          ParticipantsPageMessage.ClickedRemove({
            participantId: participantB.id,
            responseCount: 1
          }),
          ParticipantsPageMessage.SubmittedRemoveForm(),
          ParticipantsPageMessage.RequestedCloseRemoveDialog(),
          ParticipantsPageMessage.ClickedDismissError()
        ],
        commands: [[RemoveParticipant, {
          success: [
            ParticipantsPageMessage.SucceededRemoveParticipant(),
            ParticipantsPageMessage.FailedRemoveParticipant({
              failure: offline
            })
          ]
        }]],
        transition: ({ after, before, message }) =>
          !ParticipantsPageMessage.is("SubmittedRemoveForm")(message) ||
          Option.isSome(before.maybeConfirming) ||
          after === before,
        depth: 5
      })
      assert.isAbove(states, 1)
    },
    30_000
  )
})
