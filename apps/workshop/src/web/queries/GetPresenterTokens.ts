import { LoadError, toLoadError } from "#domain"
import { ApiClient } from "#services"
import { PresenterToken } from "@workshop/domain"
import { Effect, Schema } from "effect"
import { Query } from "effect/ui"

export class GetPresenterTokens
  extends Query.Service<GetPresenterTokens>()("workshop/GetPresenterTokens", {
    args: {},
    success: Schema.Array(PresenterToken),
    error: LoadError,
    staleTime: "10 seconds"
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { queryClient } = yield* ApiClient

      return () =>
        queryClient.facilitator
          .listPresenterTokens()
          .pipe(Effect.mapError(toLoadError("the Presenter Tokens")))
    })
  )
}
