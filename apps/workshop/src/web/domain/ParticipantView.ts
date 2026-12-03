import { ParticipantSnapshot } from "@workshop/domain"
import { UiSchema } from "effect/ui"

/**
 * What the Participant View shows: this device's snapshot while it's a
 * Participant, `NotJoined` when it isn't (no cookie, or it expired), or
 * `SignedOut` once the server stops taking it (the Join Code changed).
 */
export const ParticipantView = UiSchema.TaggedEnum({
  Joined: { snapshot: ParticipantSnapshot },
  NotJoined: {},
  SignedOut: {}
})
export type ParticipantView = typeof ParticipantView.Type
