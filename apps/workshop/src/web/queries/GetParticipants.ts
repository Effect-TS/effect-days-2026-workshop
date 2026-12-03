import { LoadError, toLoadError } from "#domain/LoadErrors"
import { ParticipantSummary } from "@workshop/domain"
import { Effect, Schema } from "effect"
import { Query } from "effect/ui"
import { ApiClient } from "../api/services/ApiClient.ts"

/** Every Participant who has responded, most recently active first. Polled while shown, since joining and responding aren't streamed to the Dashboard. */
export class GetParticipants
  extends Query.Service<GetParticipants>()("workshop/GetParticipants", {
    args: {},
    success: Schema.Array(ParticipantSummary),
    error: LoadError,
    staleTime: "0 seconds",
    refetchInterval: "5 seconds"
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { queryClient } = yield* ApiClient

      return () =>
        queryClient.facilitator.listParticipants().pipe(
          Effect.mapError(toLoadError("the Participants"))
        )
    })
  )
}
