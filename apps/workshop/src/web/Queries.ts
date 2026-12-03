/**
 * The frontend's queries. Each reads through {@link makeQueryClient}, which
 * retries transient failures briefly, and maps whatever failure it doesn't
 * handle into a {@link LoadError}. A query never dies: a defect would close
 * the component watching it and blank the page, while a typed failure keeps
 * the last Success for the view (see `ui/Loadable.ts`).
 */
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
import { makeQueryClient } from "./ApiClient.ts"
import { LoadError, toLoadError } from "./LoadErrors.ts"

/** Every Presentation with its Polls in order. */
export class GetPresentations extends Query.Service<GetPresentations>()("workshop/GetPresentations", {
  args: {},
  success: Schema.Array(Presentation),
  error: LoadError,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeQueryClient
      return () => client.facilitator.listPresentations().pipe(Effect.mapError(toLoadError("the Presentations")))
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
  error: LoadError,
  staleTime: "0 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeQueryClient
      return () =>
        client.participant.getSnapshot().pipe(
          Effect.catchTag("Unauthorized", () => Effect.succeed(null)),
          Effect.mapError(toLoadError("the current Poll"))
        )
    })
  )
}

/** One Poll's results, or `null` when the Poll doesn't exist. */
export class GetResults extends Query.Service<GetResults>()("workshop/GetResults", {
  args: { pollId: PollId },
  success: Schema.NullOr(ResultsSnapshot),
  error: LoadError,
  staleTime: "0 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeQueryClient
      return ({ pollId }) =>
        client.results.getResults({ params: { pollId } }).pipe(
          Effect.catchTag("PollNotFound", () => Effect.succeed(null)),
          Effect.mapError(toLoadError("this Poll's results"))
        )
    })
  )
}

/** A Presentation's Presenter snapshot (Join Code and Active Poll), or `null` when the Presentation doesn't exist. */
export class GetPresenter extends Query.Service<GetPresenter>()("workshop/GetPresenter", {
  args: { presentationId: PresentationId },
  success: Schema.NullOr(PresenterSnapshot),
  error: LoadError,
  staleTime: "0 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeQueryClient
      return ({ presentationId }) =>
        client.facilitator.getPresenter({ params: { presentationId } }).pipe(
          Effect.catchTag("PresentationNotFound", () => Effect.succeed(null)),
          Effect.mapError(toLoadError("this Presentation's Join Code and Active Poll"))
        )
    })
  )
}

/** Every Embed Key, newest first. The secrets are never listed. */
export class GetEmbedKeys extends Query.Service<GetEmbedKeys>()("workshop/GetEmbedKeys", {
  args: {},
  success: Schema.Array(EmbedKey),
  error: LoadError,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeQueryClient
      return () => client.facilitator.listEmbedKeys().pipe(Effect.mapError(toLoadError("the Embed Keys")))
    })
  )
}

/** Every Participant who has responded, most recently active first. Polled while shown, since joining and responding aren't streamed to the Dashboard. */
export class GetParticipants extends Query.Service<GetParticipants>()("workshop/GetParticipants", {
  args: {},
  success: Schema.Array(ParticipantSummary),
  error: LoadError,
  staleTime: "0 seconds",
  refetchInterval: "5 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeQueryClient
      return () => client.facilitator.listParticipants().pipe(Effect.mapError(toLoadError("the Participants")))
    })
  )
}
