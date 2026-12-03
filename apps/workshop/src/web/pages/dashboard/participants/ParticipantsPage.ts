import { ToggleTheme } from "#commands"
import { GetParticipants, GetPresentations } from "#queries"
import { ApiClient } from "#services"
import { Layer } from "effect"
import { Component } from "effect/ui"
import { RemoveParticipant } from "./commands.ts"
import { ParticipantsPageDef } from "./definition.ts"
import { init } from "./init.ts"
import { subscriptions } from "./subscriptions.ts"
import { update } from "./update.ts"
import { view } from "./view.ts"

/**
 * The Participants who have responded, listed by their anonymous ids (ADR
 * 0004: nothing else is stored about them). Removing one deletes their
 * Responses and refuses any more from that device.
 */
export const ParticipantsPageNoDeps = ParticipantsPageDef.make({
  init,
  update,
  subscriptions,
  view
})

export const ParticipantsPage = ParticipantsPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      GetParticipants.layer,
      GetPresentations.layer,
      RemoveParticipant.layer,
      ToggleTheme.layer
    ).pipe(Layer.provide(ApiClient.layer))
  )
)
