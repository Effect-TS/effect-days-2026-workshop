import { LoadError, toLoadError } from "#domain"
import { ApiClient, following, LiveStream, ResultsWrites } from "#services"
import { PollId, ResultsSnapshot } from "@workshop/domain"
import { Effect, Option, Schema, Stream } from "effect"
import { Query } from "effect/ui"

export class LiveResults
  extends Query.StreamService<LiveResults>()("workshop/LiveResults", {
    args: { pollId: PollId },
    success: Schema.Option(ResultsSnapshot),
    error: LoadError,
    idleTimeToLive: "30 seconds"
  })
{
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
      const maybeFirst = yield* queryClient.results
        .getResults({
          params: { pollId }
        })
        .pipe(
          Effect.asSome,
          Effect.catchTag("PollNotFound", () => Effect.succeedNone),
          Effect.mapError(toLoadError("this Poll's results"))
        )

      return Option.match(maybeFirst, {
        onNone: () => Stream.make(Option.none<ResultsSnapshot>()),
        onSome: (first) =>
          overlay(following(first, live.poll(pollId))).pipe(
            Stream.map(Option.some),
            // The live stream only ends when the Poll is deleted.
            Stream.concat(Stream.make(Option.none<ResultsSnapshot>()))
          )
      })
    })
  )
}
