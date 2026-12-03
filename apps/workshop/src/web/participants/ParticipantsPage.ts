import { Component } from "effect/ui"
import { RemoveParticipant } from "../Commands.ts"
import { GetParticipants, GetPresentations } from "../Queries.ts"
import { ToggleTheme } from "../Theme.ts"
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
export const ParticipantsPage = ParticipantsPageDef.make({ init, update, subscriptions, view }).pipe(
  Component.provide([GetParticipants.layer, GetPresentations.layer, RemoveParticipant.layer, ToggleTheme.layer])
)
