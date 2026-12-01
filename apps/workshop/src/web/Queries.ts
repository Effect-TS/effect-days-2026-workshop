import { Query } from "@effect/ui"
import { Presentation } from "@workshop/domain"
import { Effect, Schema } from "effect"
import { makeApiClient } from "./ApiClient.ts"

/** Every Presentation with its Polls in order. */
export class GetPresentations extends Query.Service<GetPresentations>()("workshop/GetPresentations", {
  args: {},
  success: Schema.Array(Presentation),
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient
      return () => client.facilitator.listPresentations().pipe(Effect.orDie)
    })
  )
}
