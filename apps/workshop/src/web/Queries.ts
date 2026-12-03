import { Query } from "effect/ui"
import {
  EmbedKey,
  ParticipantSnapshot,
  ParticipantSummary,
  PollId,
  Presentation,
  PresentationId,
  PresenterSnapshot,
  ResultsSnapshot
} from "@workshop/domain"
import { Effect, Schema } from "effect"
import { makeApiClient } from "./ApiClient.ts"

/** Every Presentation with its Polls in order. */
export class GetPresentations extends Query.Service<GetPresentations>()("workshop/GetPresentations", {
  args: {},
  success: Schema.Array(Presentation),
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient
      return () => client.facilitator.listPresentations().pipe(Effect.orDie)
    })
  )
}

/**
 * What the Participant View shows, or `null` when this device isn't a
 * Participant (no cookie, or it expired).
 */
export class GetParticipantSnapshot extends Query.Service<GetParticipantSnapshot>()("workshop/GetParticipantSnapshot", {
  args: {},
  success: Schema.NullOr(ParticipantSnapshot),
  staleTime: "0 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient
      return () =>
        client.participant.getSnapshot().pipe(
          Effect.catchTag("Unauthorized", () => Effect.succeed(null)),
          Effect.orDie
        )
    })
  )
}

/** One Poll's results, or `null` when the Poll doesn't exist. */
export class GetResults extends Query.Service<GetResults>()("workshop/GetResults", {
  args: { pollId: PollId },
  success: Schema.NullOr(ResultsSnapshot),
  staleTime: "0 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient
      return ({ pollId }) =>
        client.results.getResults({ params: { pollId } }).pipe(
          Effect.catchTag("PollNotFound", () => Effect.succeed(null)),
          Effect.orDie
        )
    })
  )
}

/** A Presentation's Presenter snapshot (Join Code and Active Poll), or `null` when the Presentation doesn't exist. */
export class GetPresenter extends Query.Service<GetPresenter>()("workshop/GetPresenter", {
  args: { presentationId: PresentationId },
  success: Schema.NullOr(PresenterSnapshot),
  staleTime: "0 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient
      return ({ presentationId }) =>
        client.facilitator.getPresenter({ params: { presentationId } }).pipe(
          Effect.catchTag("PresentationNotFound", () => Effect.succeed(null)),
          Effect.orDie
        )
    })
  )
}

/** Every Embed Key, newest first. The secrets are never listed. */
export class GetEmbedKeys extends Query.Service<GetEmbedKeys>()("workshop/GetEmbedKeys", {
  args: {},
  success: Schema.Array(EmbedKey),
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient
      return () => client.facilitator.listEmbedKeys().pipe(Effect.orDie)
    })
  )
}

/** Every Participant who has responded, most recently active first. Polled while shown, since joining and responding aren't streamed to the Dashboard. */
export class GetParticipants extends Query.Service<GetParticipants>()("workshop/GetParticipants", {
  args: {},
  success: Schema.Array(ParticipantSummary),
  staleTime: "0 seconds",
  refetchInterval: "5 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient
      return () => client.facilitator.listParticipants().pipe(Effect.orDie)
    })
  )
}
