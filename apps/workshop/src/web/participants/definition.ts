import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ParticipantId } from "@workshop/domain"
import { Schema } from "effect"
import { ActionResult } from "../Commands.ts"
import { GetParticipants, GetPresentations } from "../Queries.ts"
import { Theme } from "../Theme.ts"

/** Where removing a Participant stands: nothing asked, waiting for the Facilitator to confirm, or failed. */
export const Removal = UiSchema.TaggedEnum({
  Idle: {},
  Confirming: { participantId: ParticipantId, responseCount: Schema.Int },
  Failed: { error: Schema.String }
})
export type Removal = typeof Removal.Type
export type ConfirmingRemoval = typeof Removal.cases.Confirming.Type

export const Model = Schema.Struct({
  removal: Removal,
  busy: Schema.Boolean,
  /** The time the clock last ticked, to say how long ago each Participant was active. None until the first tick. */
  maybeNow: Schema.Option(Schema.Int)
})
export type Model = typeof Model.Type

export const Message = UiSchema.TaggedEnum({
  ClickedRemove: { participantId: ParticipantId, responseCount: Schema.Int },
  ConfirmedRemove: {},
  ClickedCancel: {},
  ClickedDismissError: {},
  ClickedToggleTheme: {},
  CompletedToggleTheme: { theme: Theme },
  CompletedRemove: { result: ActionResult },
  TickedClock: { now: Schema.Int }
})

export const ParticipantsPageDef = Html.component({
  name: "ParticipantsPage",
  model: Model,
  message: Message,
  queries: {
    participants: { query: GetParticipants, args: () => ({}) },
    presentations: { query: GetPresentations, args: () => ({}) }
  }
})
