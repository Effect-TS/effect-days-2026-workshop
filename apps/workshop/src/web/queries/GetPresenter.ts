import { LoadError, toLoadError } from "#domain/LoadErrors"
import { PresentationId, PresenterSnapshot } from "@workshop/domain"
import { Effect, Schema } from "effect"
import { Query } from "effect/ui"
import { makeQueryClient } from "../api/ApiClient.ts"

/** A Presentation's Presenter snapshot (Join Code and Active Poll), or `null` when the Presentation doesn't exist. */
export class GetPresenter extends Query.Service<GetPresenter>()("workshop/GetPresenter", {
  args: { presentationId: PresentationId },
  success: Schema.NullOr(PresenterSnapshot),
  error: LoadError,
  staleTime: "0 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeQueryClient

      return ({ presentationId }) =>
        client.facilitator.getPresenter({ params: { presentationId } }).pipe(
          Effect.catchTag("PresentationNotFound", () => Effect.succeed(null)),
          Effect.mapError(toLoadError("this Presentation's Join Code and Active Poll"))
        )
    })
  )
}
