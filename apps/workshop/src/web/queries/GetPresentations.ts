import { LoadError, toLoadError } from "#domain/LoadErrors"
import { Presentation } from "@workshop/domain"
import { Effect, Schema } from "effect"
import { Query } from "effect/ui"
import { makeQueryClient } from "../api/ApiClient.ts"

/** Every Presentation with its Polls in order. */
export class GetPresentations extends Query.Service<GetPresentations>()("workshop/GetPresentations", {
  args: {},
  success: Schema.Array(Presentation),
  error: LoadError,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeQueryClient

      return () => client.facilitator.listPresentations().pipe(Effect.mapError(toLoadError("the Presentations")))
    })
  )
}
