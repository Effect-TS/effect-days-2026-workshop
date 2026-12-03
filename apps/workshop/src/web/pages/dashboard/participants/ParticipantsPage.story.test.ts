import { Action, ActionFailure } from "#domain/Action"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { Story } from "effect/ui/testing"
import { now, participantA, participantB } from "../../../testing/Samples.ts"
import {
  ParticipantsPageMessage,
  ParticipantsPageNoDeps,
  RemoveParticipant
} from "./ParticipantsPage.ts"

const offline = ActionFailure.Refused({ message: "You are offline" })

const participants = Effect.gen(function*() {
  const s = yield* Story.make(ParticipantsPageNoDeps, {})

  return s.loaded("participants", [participantA, participantB]).loaded(
    "presentations",
    []
  )
})

describe("ParticipantsPage", () => {
  it.effect("follows the clock, to say how long ago each Participant was active", () =>
    Effect.gen(function*() {
      const s = yield* participants
      assert.deepStrictEqual(s.subscriptions, ["clock"])
      assert.deepStrictEqual(s.model.maybeNow, Option.none())
      s.subscription("clock", ParticipantsPageMessage.TickedClock({ now }))
      assert.deepStrictEqual(s.model.maybeNow, Option.some(now))
    }))

  it.effect("removes a Participant once the Facilitator confirms", () =>
    Effect.gen(function*() {
      const s = yield* participants
      s.send(
        ParticipantsPageMessage.ClickedRemove({
          participantId: participantA.id,
          responseCount: 3
        })
      ).expectNone()
      assert.deepStrictEqual(
        s.model.maybeConfirming,
        Option.some({ participantId: participantA.id, responseCount: 3 })
      )

      s.send(ParticipantsPageMessage.SubmittedRemoveForm())
        .expectExact(RemoveParticipant.make({ participantId: participantA.id }))
      // The dialog stays open, its button disabled, while the removal runs.
      assert.deepStrictEqual(s.model.action, Action.Running())
      assert.isTrue(Option.isSome(s.model.maybeConfirming))

      s.resolve(
        RemoveParticipant,
        ParticipantsPageMessage.SucceededRemoveParticipant()
      )
      assert.deepStrictEqual(s.model.action, Action.Idle())
      assert.deepStrictEqual(s.model.maybeConfirming, Option.none())
    }))

  it.effect("closes the dialog on a failed removal and shows why until it's dismissed", () =>
    Effect.gen(function*() {
      const s = yield* participants
      s.send(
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
      assert.deepStrictEqual(
        s.model.action,
        Action.Failed({ failure: offline })
      )
      assert.deepStrictEqual(s.model.maybeConfirming, Option.none())

      s.send(ParticipantsPageMessage.ClickedDismissError())
      assert.deepStrictEqual(s.model.action, Action.Idle())
    }))

  it.effect("dismisses the last failure when another removal starts, and cancelling removes no one", () =>
    Effect.gen(function*() {
      const s = yield* participants
      s.given((model) => ({
        ...model,
        action: Action.Failed({ failure: offline })
      }))
        .send(
          ParticipantsPageMessage.ClickedRemove({
            participantId: participantA.id,
            responseCount: 3
          })
        )
      assert.deepStrictEqual(s.model.action, Action.Idle())

      s.send(ParticipantsPageMessage.RequestedCloseRemoveDialog()).expectNone()
      assert.deepStrictEqual(s.model.maybeConfirming, Option.none())
    }))

  it("always settles a removal, and only removes the Participant confirmed", () => {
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
          ParticipantsPageMessage.FailedRemoveParticipant({ failure: offline })
        ]
      }]],
      transition: ({ after, before, message }) =>
        !ParticipantsPageMessage.is("SubmittedRemoveForm")(message) ||
        Option.isSome(before.maybeConfirming) ||
        after.action === before.action,
      invariant: (story) =>
        story.pending.length > 0 || !Action.is("Running")(story.model.action),
      depth: 5
    })
    assert.isAbove(states, 1)
  })
})
