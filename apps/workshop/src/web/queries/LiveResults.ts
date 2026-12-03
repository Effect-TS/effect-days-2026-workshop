import { LoadError, toLoadError } from "#domain/LoadErrors"
import { PollId, ResultsSnapshot } from "@workshop/domain"
import { Effect, Layer, Schema, Stream } from "effect"
import { Query } from "effect/ui"
import { makeQueryClient } from "../api/ApiClient.ts"
import * as LiveStream from "../live/services/LiveStream.ts"
import { ResultsWrites } from "../results/services/ResultsWrites.ts"

/**
 * One Poll's results, or `null` when the Poll doesn't exist, following the
 * live stream: fetched over HTTP first, then every newer snapshot the server
 * pushes, with this Participant's unconfirmed answers laid over them (see
 * `ResultsWrites`). The Participant View opens it as soon as a Poll is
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
    Effect.gen(function*() {
      const client = yield* makeQueryClient
      const live = yield* LiveStream.LiveStream
      const writes = yield* ResultsWrites

      return ({ pollId }) =>
        Stream.unwrap(
          Effect.gen(function*() {
            const first = yield* client.results.getResults({ params: { pollId } }).pipe(
              Effect.catchTag("PollNotFound", () => Effect.succeed(null)),
              Effect.mapError(toLoadError("this Poll's results"))
            )
            return first === null
              ? Stream.make(null)
              : writes.follow(
                pollId,
                Stream.make(first).pipe(Stream.concat(LiveStream.newerThan(first, live.poll(pollId))))
              )
          })
        )
    })
  ).pipe(Layer.provide(LiveStream.LiveStreamLayer))
}
