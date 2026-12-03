import { ActionFailure } from "#domain"
import { describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Form, FormEvents } from "effect/ui/kit"
import { Locator } from "effect/ui/testing"
import { now, participantA, participantB } from "../../../testing/Samples.ts"
import { RemoveParticipant } from "./commands.ts"
import { ParticipantsPageMessage } from "./definition.ts"
import { ParticipantsPageNoDeps } from "./ParticipantsPage.ts"

const submitted = FormEvents.Submitted({ fields: {}, entries: [] })
const row = (id: string) =>
  HtmlLocator.role("row", { name: new RegExp(id.slice(0, 8)) })
const removeIn = (id: string) =>
  Locator.inside(row(id), HtmlLocator.role("button", { name: "Remove" }))

const participants = Effect.gen(function*() {
  const s = yield* HtmlScene.make(ParticipantsPageNoDeps, {})

  return s.loaded("participants", [participantA, participantB])
    .loaded("presentations", [])
    .subscription("clock", ParticipantsPageMessage.TickedClock({ now }))
})

describe("ParticipantsPage", () => {
  it.effect("lists each Participant by a short id, with their Responses and when they were last active", () =>
    Effect.gen(function*() {
      const s = yield* participants
      s.expect(HtmlLocator.role("heading", { name: "Participants" })).toExist()
        .expect(Locator.inside(row(participantA.id), Locator.text("2 min ago")))
        .toExist()
        .expect(Locator.inside(row(participantB.id), Locator.text("1 min ago")))
        .toExist()
        .expect(HtmlLocator.role("button", { name: "Remove" })).toHaveCount(2)
    }))

  it.effect("waits for the clock before listing anyone", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ParticipantsPageNoDeps, {})
      s.loaded("participants", [participantA])
        .loaded("presentations", [])
        .expect(Locator.text("Loading…")).toExist()
        .expect(HtmlLocator.role("table")).toBeAbsent()
    }))

  it.effect("says when no one has responded yet", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ParticipantsPageNoDeps, {})
      s.loaded("participants", [])
        .loaded("presentations", [])
        .expect(
          Locator.text(
            "No one has responded yet. Participants show up here after their first Response."
          )
        )
        .toExist()
    }))

  it.effect("removes a Participant after confirming", () =>
    Effect.gen(function*() {
      const s = yield* participants
      const heading = HtmlLocator.role("heading", {
        name: "Remove Participant a1b2c3d4?"
      })
      s.click(removeIn(participantA.id))
        .expect(heading).toExist()
        .expect(Locator.text("Their 3 Responses will be deleted")).toExist()
        .childEmit(Form, submitted)
        .expectExact(RemoveParticipant.make({ participantId: participantA.id }))
        .expect(HtmlLocator.role("button", { name: "Remove Participant" }))
        .toBeDisabled()
        .expect(removeIn(participantB.id)).toBeDisabled()
        .resolve(
          RemoveParticipant,
          ParticipantsPageMessage.SucceededRemoveParticipant()
        )
        .expect(heading).toBeAbsent()
    }))

  it.effect("shows why a removal failed until it's dismissed", () =>
    Effect.gen(function*() {
      const s = yield* participants
      s.click(removeIn(participantB.id))
        .expect(Locator.text("Their Response will be deleted")).toExist()
        .childEmit(Form, submitted)
        .resolve(
          RemoveParticipant,
          ParticipantsPageMessage.FailedRemoveParticipant({
            failure: ActionFailure.Refused({ message: "Gone" })
          })
        )
        .expect(HtmlLocator.role("alert")).toHaveText("Gone")
        .expect(removeIn(participantA.id)).toBeDisabled(false)
        .click(HtmlLocator.role("button", { name: "Dismiss" }))
        .expect(HtmlLocator.role("alert")).toBeAbsent()
    }))
})
