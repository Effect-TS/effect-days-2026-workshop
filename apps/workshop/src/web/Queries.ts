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
  type ParticipantResponse,
  ParticipantSnapshot,
  ParticipantSummary,
  PollId,
  Presentation,
  PresentationId,
  PresenterSnapshot,
  ResultsSnapshot
} from "@workshop/domain"
import { Context, Effect, Exit, Layer, Predicate, PubSub, Schema, Stream } from "effect"
import { makeQueryClient } from "./ApiClient.ts"
import * as LiveStream from "./LiveStream.ts"
import { LoadError, toLoadError } from "./LoadErrors.ts"
import { ResultsOverlay } from "./ResultsOverlay.ts"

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

/**
 * The snapshots `Respond` got back from the server, laid over older live
 * snapshots. A `Respond` patch is held only until the next live snapshot, and
 * that one can predate the write: without this, the old answer would flash
 * back until the stream caught up. One instance must back both
 * {@link LiveParticipant} and `Respond` (see `ParticipantLayer`).
 */
export class ParticipantWrites extends Context.Service<
  ParticipantWrites,
  {
    readonly record: (snapshot: ParticipantSnapshot) => void
    readonly overlay: (snapshot: ParticipantSnapshot) => ParticipantSnapshot
    /** The Response the server last said it holds for this Participant, from either source. */
    readonly serverResponse: () => ParticipantResponse | null
  }
>()("workshop/ParticipantWrites") {
  static readonly layer = Layer.sync(ParticipantWrites, () => {
    let written: ParticipantSnapshot | null = null
    let newest: ParticipantSnapshot | null = null
    return ParticipantWrites.of({
      record: (snapshot) => {
        newest = LiveStream.newest(newest, snapshot)
        if (LiveStream.isNewer(snapshot, written)) written = snapshot
      },
      serverResponse: () => newest?.response ?? null,
      overlay: (snapshot) => {
        newest = LiveStream.newest(newest, snapshot)
        if (written === null) return snapshot
        // The stream caught up: drop the record.
        if (snapshot.revision >= written.revision) {
          written = null
          return snapshot
        }
        return written
      }
    })
  })
}

/**
 * The Participant View's state, following the live stream: fetched over
 * HTTP first (so a load failure or a missing cookie shows at once), then
 * every newer snapshot the server pushes. `Respond` patches it optimistically.
 */
export class LiveParticipant extends Query.StreamService<LiveParticipant>()("workshop/LiveParticipant", {
  args: {},
  success: ParticipantView,
  error: LoadError
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeQueryClient
      const live = yield* LiveStream.LiveStream
      const writes = yield* ParticipantWrites
      return () =>
        Stream.unwrap(
          Effect.gen(function* () {
            const first = yield* client.participant.getSnapshot().pipe(
              Effect.catchTag("Unauthorized", () => Effect.succeed(null)),
              Effect.mapError(toLoadError("the current Poll"))
            )
            if (first === null) {
              return Stream.succeed<ParticipantView>({ _tag: "NotJoined" })
            }
            return Stream.make(first).pipe(
              Stream.concat(newerThan(first, live.participant)),
              Stream.map((snapshot): ParticipantView => ({ _tag: "Joined", snapshot: writes.overlay(snapshot) })),
              // The live stream only ends when the server refuses this Participant.
              // Stay open after that, so the entry isn't refetched into `NotJoined`.
              Stream.concat(Stream.succeed<ParticipantView>({ _tag: "SignedOut" })),
              Stream.concat(Stream.never)
            )
          })
        )
    })
  ).pipe(Layer.provide(LiveStream.LiveStreamLayer))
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

/**
 * This Participant's answers, laid over {@link LiveResults} until the
 * server's results count them (see `ResultsOverlay.ts`). `Respond` wraps
 * each write in `track`, and `follow` turns a Poll's server snapshots into
 * the ones to show, emitting again whenever a write starts or settles. One
 * instance must back both (see `ParticipantLayer`).
 */
export class ResultsWrites extends Context.Service<
  ResultsWrites,
  {
    readonly track: (
      pollId: PollId,
      from: ParticipantResponse | null,
      to: ParticipantResponse
    ) => <A extends { readonly revision: number }, E, R>(write: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
    readonly follow: (pollId: PollId, server: Stream.Stream<ResultsSnapshot>) => Stream.Stream<ResultsSnapshot>
  }
>()("workshop/ResultsWrites") {
  static readonly layer = Layer.effect(
    ResultsWrites,
    Effect.gen(function* () {
      const overlay = new ResultsOverlay()
      const changed = yield* PubSub.unbounded<PollId>()
      const changedUnsafe = (pollId: PollId) => {
        PubSub.publishUnsafe(changed, pollId)
      }
      return ResultsWrites.of({
        track: (pollId, from, to) => (write) =>
          Effect.suspend(() => {
            const id = overlay.issue(pollId, from, to)
            changedUnsafe(pollId)
            return write.pipe(
              Effect.onExit((exit) =>
                Effect.sync(() => {
                  if (Exit.isSuccess(exit)) overlay.confirm(id, exit.value.revision)
                  else overlay.drop(id)
                  changedUnsafe(pollId)
                })
              )
            )
          }),
        follow: (pollId, server) =>
          Stream.merge(
            server.pipe(Stream.tap((snapshot) => Effect.sync(() => overlay.received(snapshot)))),
            Stream.fromPubSub(changed).pipe(Stream.filter((changedId) => changedId === pollId))
          ).pipe(
            Stream.map(() => overlay.view(pollId)),
            Stream.filter(Predicate.isNotNull)
          )
      })
    })
  )
}

/**
 * One Poll's results, or `null` when the Poll doesn't exist, following the
 * live stream: fetched over HTTP first, then every newer snapshot the server
 * pushes, with this Participant's unconfirmed answers laid over them (see
 * {@link ResultsWrites}). The Participant View opens it as soon as a Poll is
 * active, so the results are ready when they answer. Closes soon after
 * nothing watches it.
 */
export class LiveResults extends Query.StreamService<LiveResults>()("workshop/LiveResults", {
  args: { pollId: PollId },
  success: Schema.NullOr(ResultsSnapshot),
  error: LoadError,
  idleTimeToLive: "30 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeQueryClient
      const live = yield* LiveStream.LiveStream
      const writes = yield* ResultsWrites
      return ({ pollId }) =>
        Stream.unwrap(
          Effect.gen(function* () {
            const first = yield* client.results.getResults({ params: { pollId } }).pipe(
              Effect.catchTag("PollNotFound", () => Effect.succeed(null)),
              Effect.mapError(toLoadError("this Poll's results"))
            )
            return first === null
              ? Stream.make(null)
              : writes.follow(pollId, Stream.make(first).pipe(Stream.concat(newerThan(first, live.poll(pollId)))))
          })
        )
    })
  ).pipe(Layer.provide(LiveStream.LiveStreamLayer))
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

/** The snapshots of `live` newer than `first`, and newer than each other: a reconnect can replay older ones. */
function newerThan<A extends { readonly revision: number }>(first: A, live: Stream.Stream<A>): Stream.Stream<A> {
  return Stream.suspend(() => {
    let revision = first.revision
    return live.pipe(
      Stream.filter((snapshot) => {
        if (snapshot.revision <= revision) return false
        revision = snapshot.revision
        return true
      })
    )
  })
}
