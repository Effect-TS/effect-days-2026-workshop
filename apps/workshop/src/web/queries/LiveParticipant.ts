import { LoadError, toLoadError } from "#domain/LoadErrors"
import { ParticipantView } from "#domain/ParticipantView"
import { Effect, Layer, Stream } from "effect"
import { Query } from "effect/ui"
import { makeQueryClient } from "../api/ApiClient.ts"
import * as LiveStream from "../live/services/LiveStream.ts"
import { ParticipantWrites } from "../participants/services/ParticipantWrites.ts"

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
    Effect.gen(function*() {
      const client = yield* makeQueryClient
      const live = yield* LiveStream.LiveStream
      const writes = yield* ParticipantWrites

      return () =>
        Stream.unwrap(
          Effect.gen(function*() {
            const first = yield* client.participant.getSnapshot().pipe(
              Effect.catchTag("Unauthorized", () => Effect.succeed(null)),
              Effect.mapError(toLoadError("the current Poll"))
            )
            if (first === null) {
              return Stream.succeed<ParticipantView>({ _tag: "NotJoined" })
            }
            return Stream.make(first).pipe(
              Stream.concat(LiveStream.newerThan(first, live.participant)),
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
