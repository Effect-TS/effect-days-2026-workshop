import { LoadError, toLoadError } from "#domain/LoadErrors"
import { PollId, ResultsSnapshot } from "@workshop/domain"
import { Effect, Schema } from "effect"
import { Query } from "effect/ui"
import { makeQueryClient } from "../api/ApiClient.ts"

/** One Poll's results, or `null` when the Poll doesn't exist. */
export class GetResults extends Query.Service<GetResults>()("workshop/GetResults", {
  args: { pollId: PollId },
  success: Schema.NullOr(ResultsSnapshot),
  error: LoadError,
  staleTime: "0 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeQueryClient

      return ({ pollId }) =>
        client.results.getResults({ params: { pollId } }).pipe(
          Effect.catchTag("PollNotFound", () => Effect.succeed(null)),
          Effect.mapError(toLoadError("this Poll's results"))
        )
    })
  )
}
