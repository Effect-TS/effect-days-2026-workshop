import { ParticipantSnapshot } from "@workshop/domain"
import { Schema } from "effect"

/**
 * What the Participant View shows: this device's snapshot while it's a
 * Participant, `NotJoined` when it isn't (no cookie, or it expired), or
 * `SignedOut` once the server stops taking it (the Join Code changed).
 */
export const ParticipantView = Schema.Union([
  Schema.TaggedStruct("Joined", { snapshot: ParticipantSnapshot }),
  Schema.TaggedStruct("NotJoined", {}),
  Schema.TaggedStruct("SignedOut", {})
])
export type ParticipantView = typeof ParticipantView.Type
