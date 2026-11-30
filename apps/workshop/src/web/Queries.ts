import { Query } from "@effect/ui"
import { Effect, Schema } from "effect"
import { HttpApiClient } from "effect/http-api"
import { Api, CurrentUser, RegistrationStatus } from "@workshop/domain"

const makeClient = HttpApiClient.make(Api, { baseUrl: location.origin })

/** Loads the current signed-in Participant or Facilitator, or `null` when signed out. */
export class GetMe extends Query.Service<GetMe>()("workshop/GetMe", {
  args: {},
  success: Schema.NullOr(CurrentUser),
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeClient
      return () =>
        client.auth.me().pipe(
          Effect.catchTag("Unauthorized", () => Effect.succeed(null)),
          Effect.orDie
        )
    })
  )
}

/** Loads Registration status and live Participant count for the Facilitator Join Screen. */
export class GetRegistrationStatus extends Query.Service<GetRegistrationStatus>()("workshop/GetRegistrationStatus", {
  args: {},
  success: Schema.NullOr(RegistrationStatus),
  staleTime: "2 seconds",
  refetchInterval: "3 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeClient
      return () =>
        client.registration.status().pipe(
          Effect.catchTag("Unauthorized", () => Effect.succeed(null)),
          Effect.catchTag("Forbidden", () => Effect.succeed(null)),
          Effect.orDie
        )
    })
  )
}
