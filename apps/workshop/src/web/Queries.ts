/**
 * The frontend's queries. Each reads through {@link makeQueryClient}, which
 * retries transient failures briefly, and maps whatever failure it doesn't
 * handle into a {@link LoadError}. A query never dies: a defect would close
 * the component watching it and blank the page, while a typed failure keeps
 * the last Success for the view (see `ui/Loadable.ts`).
 */
import { Query, UiSchema } from "effect/ui"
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
import { Context, Effect, Exit, Filter, Layer, Option, PubSub, Schema, Stream } from "effect"
import { makeQueryClient } from "./ApiClient.ts"
import * as LiveStream from "./LiveStream.ts"
import { LoadError, toLoadError } from "./LoadErrors.ts"
import { type AnswerChange, ResultsOverlay } from "./ResultsOverlay.ts"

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
export const ParticipantView = UiSchema.TaggedEnum({
  Joined: { snapshot: ParticipantSnapshot },
  NotJoined: {},
  SignedOut: {}
})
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
    readonly serverResponse: () => Option.Option<ParticipantResponse>
  }
>()("workshop/ParticipantWrites") {
  static readonly layer = Layer.sync(ParticipantWrites, () => {
    let maybeWritten = Option.none<ParticipantSnapshot>()
    let maybeNewest = Option.none<ParticipantSnapshot>()

    return ParticipantWrites.of({
      record: (snapshot) => {
        maybeNewest = LiveStream.newest(maybeNewest, Option.some(snapshot))
        if (LiveStream.isNewer(snapshot, maybeWritten)) {
          maybeWritten = Option.some(snapshot)
        }
      },
      serverResponse: () => Option.flatMapNullishOr(maybeNewest, (newest) => newest.response),
      overlay: (snapshot) => {
        maybeNewest = LiveStream.newest(maybeNewest, Option.some(snapshot))
        if (Option.isNone(maybeWritten)) {
          return snapshot
        }

        const written = maybeWritten.value
        if (snapshot.revision >= written.revision) {
          // The stream caught up: drop the record.
          maybeWritten = Option.none()
          return snapshot
        } else {
          return written
        }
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
            const maybeFirst = yield* client.participant.getSnapshot().pipe(
              Effect.asSome,
              Effect.catchTag("Unauthorized", () => Effect.succeedNone),
              Effect.mapError(toLoadError("the current Poll"))
            )

            return Option.match(maybeFirst, {
              onNone: () => Stream.succeed(ParticipantView.NotJoined()),
              onSome: (first) => followParticipant(first, { live: live.participant, writes })
            })
          })
        )
    })
  ).pipe(Layer.provide(LiveStream.LiveStreamLayer))
}

/** One Poll's results, or none when the Poll doesn't exist. */
export class GetResults extends Query.Service<GetResults>()("workshop/GetResults", {
  args: { pollId: PollId },
  success: Schema.Option(ResultsSnapshot),
  error: LoadError,
  staleTime: "0 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeQueryClient

      return ({ pollId }) =>
        client.results.getResults({ params: { pollId } }).pipe(
          Effect.asSome,
          Effect.catchTag("PollNotFound", () => Effect.succeedNone),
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
      change: AnswerChange
    ) => <A extends LiveStream.Revisioned, E, R>(write: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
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
        track: (pollId, change) => (write) =>
          Effect.suspend(() => {
            const id = overlay.issue(pollId, change)
            changedUnsafe(pollId)

            return write.pipe(
              Effect.onExit((exit) =>
                Effect.sync(() => {
                  if (Exit.isSuccess(exit)) {
                    overlay.confirm(id, exit.value.revision)
                  } else {
                    overlay.drop(id)
                  }
                  changedUnsafe(pollId)
                })
              )
            )
          }),
        follow: (pollId, server) =>
          Stream.merge(
            server.pipe(Stream.tap((snapshot) => Effect.sync(() => overlay.received(snapshot)))),
            Stream.fromPubSub(changed).pipe(Stream.filter((changedId) => changedId === pollId))
          ).pipe(Stream.filterMap(Filter.fromPredicateOption(() => overlay.view(pollId))))
      })
    })
  )
}

/**
 * One Poll's results, or none when the Poll doesn't exist, following the
 * live stream: fetched over HTTP first, then every newer snapshot the server
 * pushes, with this Participant's unconfirmed answers laid over them (see
 * {@link ResultsWrites}). The Participant View opens it as soon as a Poll is
 * active, so the results are ready when they answer. Closes soon after
 * nothing watches it.
 */
export class LiveResults extends Query.StreamService<LiveResults>()("workshop/LiveResults", {
  args: { pollId: PollId },
  success: Schema.Option(ResultsSnapshot),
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
            const maybeFirst = yield* client.results.getResults({ params: { pollId } }).pipe(
              Effect.asSome,
              Effect.catchTag("PollNotFound", () => Effect.succeedNone),
              Effect.mapError(toLoadError("this Poll's results"))
            )

            return Option.match(maybeFirst, {
              onNone: () => Stream.make(Option.none<ResultsSnapshot>()),
              onSome: (first) =>
                writes
                  .follow(pollId, Stream.make(first).pipe(Stream.concat(newerThan(first, live.poll(pollId)))))
                  .pipe(Stream.map(Option.some))
            })
          })
        )
    })
  ).pipe(Layer.provide(LiveStream.LiveStreamLayer))
}

/** A Presentation's Presenter snapshot (Join Code and Active Poll), or none when the Presentation doesn't exist. */
export class GetPresenter extends Query.Service<GetPresenter>()("workshop/GetPresenter", {
  args: { presentationId: PresentationId },
  success: Schema.Option(PresenterSnapshot),
  error: LoadError,
  staleTime: "0 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeQueryClient

      return ({ presentationId }) =>
        client.facilitator.getPresenter({ params: { presentationId } }).pipe(
          Effect.asSome,
          Effect.catchTag("PresentationNotFound", () => Effect.succeedNone),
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

/**
 * The Participant View for a joined Participant: `first`, then every newer
 * live snapshot, each with this Participant's unconfirmed writes laid over it.
 */
function followParticipant(
  first: ParticipantSnapshot,
  { live, writes }: { readonly live: Stream.Stream<ParticipantSnapshot>; readonly writes: ParticipantWrites["Service"] }
): Stream.Stream<ParticipantView> {
  return Stream.make(first).pipe(
    Stream.concat(newerThan(first, live)),
    Stream.map((snapshot) => ParticipantView.Joined({ snapshot: writes.overlay(snapshot) })),
    // The live stream only ends when the server refuses this Participant.
    // Stay open after that, so the entry isn't refetched into `NotJoined`.
    Stream.concat(Stream.succeed(ParticipantView.SignedOut())),
    Stream.concat(Stream.never)
  )
}

/** The snapshots of `live` newer than `first`, and newer than each other: a reconnect can replay older ones. */
function newerThan<A extends LiveStream.Revisioned>(first: A, live: Stream.Stream<A>): Stream.Stream<A> {
  return live.pipe(
    Stream.mapAccum(
      () => first.revision,
      (revision, snapshot) => (snapshot.revision > revision ? [snapshot.revision, [snapshot]] : [revision, []])
    )
  )
}
