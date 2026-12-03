import { ParticipantSnapshot } from "@workshop/domain"
import { UiSchema } from "effect/ui"

export const ParticipantView = UiSchema.TaggedEnum({
  Joined: { snapshot: ParticipantSnapshot },
  NotJoined: {},
  SignedOut: {}
})
export type ParticipantView = typeof ParticipantView.Type
