import { LoadError, toLoadError } from "#domain/LoadErrors"
import { ParticipantView } from "#domain/ParticipantView"
import { Effect, Option, Stream } from "effect"
import { Query } from "effect/ui"
import { ApiClient } from "../api/services/ApiClient.ts"
import { following, LiveStream } from "../live/services/LiveStream.ts"
import { ParticipantWrites } from "../participants/services/ParticipantWrites.ts"

/**
 * The Participant View's state, following the live stream: fetched over
 * HTTP first (so a load failure or a missing cookie shows at once), then
 * every newer snapshot the server pushes, each with the snapshot `Respond`
 * got back laid over older ones (see `ParticipantWrites`). `Respond` patches
 * it optimistically.
 */
export class LiveParticipant
  extends Query.StreamService<LiveParticipant>()("workshop/LiveParticipant", {
    args: {},
    success: ParticipantView,
    error: LoadError
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { queryClient } = yield* ApiClient
      const live = yield* LiveStream
      const writes = yield* ParticipantWrites

      return () =>
        Stream.unwrap(
          Effect.gen(function*() {
            const maybeFirst = yield* queryClient.participant.getSnapshot()
              .pipe(
                Effect.asSome,
                Effect.catchTag("Unauthorized", () => Effect.succeedNone),
                Effect.mapError(toLoadError("the current Poll"))
              )

            return Option.match(maybeFirst, {
              onNone: (): Stream.Stream<ParticipantView> =>
                Stream.make(ParticipantView.NotJoined()),
              onSome: (first) =>
                following(first, live.participant).pipe(
                  Stream.map((snapshot) =>
                    ParticipantView.Joined({
                      snapshot: writes.overlay(snapshot)
                    })
                  ),
                  // The live stream only ends when the server refuses this Participant.
                  // Stay open after that, so the entry isn't refetched into `NotJoined`.
                  Stream.concat(Stream.make(ParticipantView.SignedOut())),
                  Stream.concat(Stream.never)
                )
            })
          })
        )
    })
  )
}
