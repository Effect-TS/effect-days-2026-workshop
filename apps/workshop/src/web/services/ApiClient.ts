import { type ActionFailure, toActionFailure } from "#domain"
import { Api, STAND_IN_FACILITATOR_HEADER } from "@workshop/domain"
import { Context, Effect, flow, Layer, Schedule } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { withOutcome } from "./Spans.ts"

// The deployed Worker ignores this: Cloudflare Access signs Facilitators in.
const STAND_IN_FACILITATOR_EMAIL = "facilitator@localhost"

const QUERY_ATTEMPT_TIMEOUT = "10 seconds"

const QUERY_RETRIES = 3

const queryBackoff = Schedule.exponential("250 millis").pipe(Schedule.jittered)

const withFacilitatorHeader = HttpClient.mapRequest(
  HttpClientRequest.setHeader(
    STAND_IN_FACILITATOR_HEADER,
    STAND_IN_FACILITATOR_EMAIL
  )
)

export type WorkshopClient = HttpApiClient.ForApi<typeof Api>

export class ApiClient extends Context.Service<
  ApiClient,
  {
    /** Never retried: repeating a write could apply it twice. */
    readonly client: WorkshopClient
    /** Retries, so use it only for reads. */
    readonly queryClient: WorkshopClient
  }
>()("api/ApiClient") {
  static readonly layer = Layer.effect(
    ApiClient,
    Effect.gen(function*() {
      // No base URL, so requests go to the page's own origin and a test's HTTP
      // client can supply one.
      const client = yield* HttpApiClient.make(Api, {
        transformClient: withFacilitatorHeader
      })
      const queryClient = yield* HttpApiClient.make(Api, {
        transformClient: flow(
          withFacilitatorHeader,
          HttpClient.timeout(QUERY_ATTEMPT_TIMEOUT),
          HttpClient.retryTransient({
            schedule: queryBackoff,
            times: QUERY_RETRIES
          })
        )
      })

      return ApiClient.of({ client, queryClient })
    })
  )
}

export const failingWithActionFailure = <A, E, R>(
  effect: Effect.Effect<A, E, R>
): Effect.Effect<A, ActionFailure, R> =>
  effect.pipe(withOutcome, Effect.mapError(toActionFailure))
