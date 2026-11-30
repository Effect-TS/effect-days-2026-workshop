import { Query } from "@effect/ui"
import { Effect } from "effect"
import { Workshop } from "@workshop/domain"
import { makeApiClient } from "./ApiClient.ts"

/** Loads the Workshop from the HTTP API, through the typed client. */
export class GetWorkshop extends Query.Service<GetWorkshop>()("workshop/GetWorkshop", {
  args: {},
  success: Workshop,
  staleTime: "1 minute"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient
      return () => client.workshop.get().pipe(Effect.orDie)
    })
  )
}
