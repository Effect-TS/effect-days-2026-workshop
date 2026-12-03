import { GetParticipants, GetPresentations } from "#queries"
import { annotated, ApiClient, Attr, failingWithActionFailure } from "#services"
import { ParticipantId } from "@workshop/domain"
import { Effect } from "effect"
import { Command } from "effect/ui"
import { ParticipantsPageMessage } from "./definition.ts"

export class RemoveParticipant extends Command.Service<RemoveParticipant>()(
  "participants/RemoveParticipant",
  {
    args: { participantId: ParticipantId },
    success: ParticipantsPageMessage,
    invalidates: () => [GetParticipants, GetPresentations]
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ participantId }) =>
        client.facilitator
          .removeParticipant({ params: { participantId } })
          .pipe(
            failingWithActionFailure,
            Effect.match({
              onSuccess: () =>
                ParticipantsPageMessage.SucceededRemoveParticipant(),
              onFailure: (failure) =>
                ParticipantsPageMessage.FailedRemoveParticipant({ failure })
            }),
            annotated({ [Attr.participantId]: participantId })
          )
    })
  )
}
