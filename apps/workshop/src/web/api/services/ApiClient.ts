import { type ActionFailure, toActionFailure } from "#domain/Action"
import { Api, STAND_IN_FACILITATOR_HEADER } from "@workshop/domain"
import { Context, Effect, flow, Layer, Schedule } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { withOutcome } from "../../telemetry/Spans.ts"

/**
 * The email the Dashboard signs in with through the stand-in Facilitator
 * identity in local dev. The deployed Worker ignores it: there Cloudflare
 * Access signs the Facilitator in and adds its own JWT to each request.
 */
const STAND_IN_FACILITATOR_EMAIL = "facilitator@localhost"

/** How long a query's request may wait for a response before it counts as a transient failure. */
const QUERY_ATTEMPT_TIMEOUT = "10 seconds"

/** Up to 3 retries, from a quarter second with jittered exponential backoff: about 2 seconds in all. */
const QUERY_RETRIES = 3

const queryBackoff = Schedule.exponential("250 millis").pipe(Schedule.jittered)

const withFacilitatorHeader = HttpClient.mapRequest(
  HttpClientRequest.setHeader(
    STAND_IN_FACILITATOR_HEADER,
    STAND_IN_FACILITATOR_EMAIL
  )
)

/** The typed client for the Workshop HTTP API. */
export type WorkshopClient = HttpApiClient.ForApi<typeof Api>

/**
 * The Workshop HTTP API, served from the same origin as the page. Queries,
 * Commands and the live streams capture it, so a component never names it.
 */
export class ApiClient extends Context.Service<
  ApiClient,
  {
    /** For Commands and live streams: each request is sent once, since repeating a write could apply it twice. */
    readonly client: WorkshopClient
    /**
     * For queries: every request is a read, so it's safe to repeat. Each
     * attempt times out on its own, and a network failure, a timeout or a
     * transient status (408, 429, 500, 502, 503, 504) retries briefly before
     * the query fails. That covers the moments after a laptop wakes or a tab
     * returns, when the network isn't back yet.
     */
    readonly queryClient: WorkshopClient
  }
>()("api/ApiClient") {
  static readonly layer = Layer.effect(
    ApiClient,
    Effect.gen(function*() {
      // No base URL: each request's path is relative, so it goes to the page's
      // own origin, and a test's HTTP client can give it one.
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

/**
 * Records a call's outcome on the current span as `workshop.outcome` and
 * turns its failure into an {@link ActionFailure}, for the calling Command to
 * report as one of its component's messages.
 */
export const failingWithActionFailure = <A, E, R>(
  effect: Effect.Effect<A, E, R>
): Effect.Effect<A, ActionFailure, R> =>
  effect.pipe(withOutcome, Effect.mapError(toActionFailure))
