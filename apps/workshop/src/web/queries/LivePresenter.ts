import { LoadError, toLoadError } from "#domain/LoadErrors"
import { PresentationId, PresenterSnapshot } from "@workshop/domain"
import { Effect, Option, Schema, Stream } from "effect"
import { Query } from "effect/ui"
import { ApiClient } from "../api/services/ApiClient.ts"
import { following, LiveStream } from "../live/services/LiveStream.ts"

/**
 * A Presentation's Presenter snapshot (Join Code and Active Poll), or none
 * when the Presentation doesn't exist, following the live stream: fetched
 * over HTTP first, then every newer snapshot the server pushes. The
 * Dashboard and the Presenter View share one entry per Presentation.
 */
export class LivePresenter
  extends Query.StreamService<LivePresenter>()("workshop/LivePresenter", {
    args: { presentationId: PresentationId },
    success: Schema.Option(PresenterSnapshot),
    error: LoadError,
    idleTimeToLive: "30 seconds"
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { queryClient } = yield* ApiClient
      const live = yield* LiveStream

      return ({ presentationId }) =>
        Stream.unwrap(
          Effect.gen(function*() {
            const maybeFirst = yield* queryClient.facilitator.getPresenter({
              params: { presentationId }
            }).pipe(
              Effect.asSome,
              Effect.catchTag("PresentationNotFound", () => Effect.succeedNone),
              Effect.mapError(
                toLoadError("this Presentation's Join Code and Active Poll")
              )
            )

            return Option.match(maybeFirst, {
              onNone: () => Stream.make(Option.none<PresenterSnapshot>()),
              onSome: (first) =>
                following(first, live.presentation(presentationId)).pipe(
                  Stream.map(Option.some)
                )
            })
          })
        )
    })
  )
}
