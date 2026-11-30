import { Query } from "@effect/ui"
import { Effect } from "effect"
import { HttpApiClient } from "effect/http-api"
import { Api, Workshop } from "@workshop/domain"

/** Loads the Workshop from the HTTP API, through the typed client. */
export class GetWorkshop extends Query.Service<GetWorkshop>()("workshop/GetWorkshop", {
  args: {},
  success: Workshop,
  staleTime: "1 minute"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* HttpApiClient.make(Api, { baseUrl: location.origin })
      return () => client.workshop.get().pipe(Effect.orDie)
    })
  )
}
