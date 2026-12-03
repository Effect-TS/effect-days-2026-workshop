import { LoadError, toLoadError } from "#domain/LoadErrors"
import { PollId, ResultsSnapshot } from "@workshop/domain"
import { Effect, Option, Schema, Stream } from "effect"
import { Query } from "effect/ui"
import { ApiClient } from "../api/services/ApiClient.ts"
import { following, LiveStream } from "../live/services/LiveStream.ts"
import { ResultsWrites } from "../results/services/ResultsWrites.ts"

/**
 * One Poll's results, or none when the Poll doesn't exist, following the
 * live stream: fetched over HTTP first, then every newer snapshot the server
 * pushes. Every watcher of a Poll shares one entry and one open stream.
 * Closes soon after nothing watches it.
 */
export class LiveResults
  extends Query.StreamService<LiveResults>()("workshop/LiveResults", {
    args: { pollId: PollId },
    success: Schema.Option(ResultsSnapshot),
    error: LoadError,
    idleTimeToLive: "30 seconds"
  })
{
  /** The server's results as they are. */
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { queryClient } = yield* ApiClient
      const live = yield* LiveStream

      return ({ pollId }) =>
        followResults(pollId, {
          queryClient,
          live,
          overlay: (server) => server
        })
    })
  )

  /**
   * For a page that answers: this Participant's unconfirmed answers laid
   * over the server's results (see `ResultsWrites`). The same `ResultsWrites`
   * must back `Respond`.
   */
  static readonly layerWithWrites = this.toLayer(
    Effect.gen(function*() {
      const { queryClient } = yield* ApiClient
      const live = yield* LiveStream
      const writes = yield* ResultsWrites

      return ({ pollId }) =>
        followResults(pollId, {
          queryClient,
          live,
          overlay: (server) => writes.follow(pollId, server)
        })
    })
  )
}

/** The Poll's results fetched over HTTP, or none when it doesn't exist, then its live snapshots through `overlay`. */
function followResults(
  pollId: PollId,
  { live, overlay, queryClient }: {
    readonly queryClient: ApiClient["Service"]["queryClient"]
    readonly live: LiveStream["Service"]
    readonly overlay: (
      server: Stream.Stream<ResultsSnapshot>
    ) => Stream.Stream<ResultsSnapshot>
  }
): Stream.Stream<Option.Option<ResultsSnapshot>, LoadError> {
  return Stream.unwrap(
    Effect.gen(function*() {
      const maybeFirst = yield* queryClient.results.getResults({
        params: { pollId }
      }).pipe(
        Effect.asSome,
        Effect.catchTag("PollNotFound", () => Effect.succeedNone),
        Effect.mapError(toLoadError("this Poll's results"))
      )

      return Option.match(maybeFirst, {
        onNone: () => Stream.make(Option.none<ResultsSnapshot>()),
        onSome: (first) =>
          overlay(following(first, live.poll(pollId))).pipe(
            Stream.map(Option.some)
          )
      })
    })
  )
}
