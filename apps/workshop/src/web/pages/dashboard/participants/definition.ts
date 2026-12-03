import { ActionFailure } from "#domain"
import { GetParticipants, GetPresentations } from "#queries"
import { ParticipantId } from "@workshop/domain"
import { Schema } from "effect"
import { type Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

export const ParticipantsPageModel = Schema.Struct({
  /** The Participant waiting for the Facilitator to confirm their removal. */
  maybeConfirming: Schema.Option(
    Schema.Struct({ participantId: ParticipantId, responseCount: Schema.Int })
  ),
  /** Why the last removal failed, shown until it's dismissed or another starts. */
  maybeFailure: Schema.Option(ActionFailure),
  /** The time the clock last ticked, to say how long ago each Participant was active. None until the first tick. */
  maybeNow: Schema.Option(Schema.Int)
})
export type ParticipantsPageModel = typeof ParticipantsPageModel.Type

export const ParticipantsPageMessage = UiSchema.TaggedEnum({
  ClickedRemove: { participantId: ParticipantId, responseCount: Schema.Int },
  SubmittedRemoveForm: {},
  RequestedCloseRemoveDialog: {},
  ClickedDismissError: {},
  ClickedToggleTheme: {},
  TickedClock: { now: Schema.Int },
  SucceededRemoveParticipant: {},
  FailedRemoveParticipant: { failure: ActionFailure }
})
export type ParticipantsPageMessage = typeof ParticipantsPageMessage.Type

export const ParticipantsPageDef = Html.component({
  name: "ParticipantsPage",
  model: ParticipantsPageModel,
  message: ParticipantsPageMessage,
  queries: {
    participants: { query: GetParticipants, args: () => ({}) },
    presentations: { query: GetPresentations, args: () => ({}) }
  }
})

/** `$` in the page's update handlers, for the update helpers they compose. */
export type ParticipantsPageUpdate = Component.Update<
  ParticipantsPageModel,
  ParticipantsPageMessage,
  never,
  {},
  {
    readonly participants: Component.QueryOne<typeof GetParticipants>
    readonly presentations: Component.QueryOne<typeof GetPresentations>
  }
>
