import type { ActionResult } from "#domain/ActionResult"
import { invalidPollText, invalidResponseText } from "#domain/InvalidInputText"
import { Api, InvalidPoll, InvalidResponse, STAND_IN_FACILITATOR_HEADER } from "@workshop/domain"
import { Effect, flow, Schedule, Schema } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { withOutcome } from "../telemetry/Spans.ts"

/**
 * The email the Dashboard signs in with through the stand-in Facilitator
 * identity in local dev. The deployed Worker ignores it: there Cloudflare
 * Access signs the Facilitator in and adds its own JWT to each request.
 */
export const STAND_IN_FACILITATOR_EMAIL = "facilitator@localhost"

const withFacilitatorHeader = HttpClient.mapRequest(
  HttpClientRequest.setHeader(STAND_IN_FACILITATOR_HEADER, STAND_IN_FACILITATOR_EMAIL)
)

/** The typed client for the Workshop HTTP API, served from the same origin as the page. */
export const makeApiClient = HttpApiClient.make(Api, {
  baseUrl: location.origin,
  transformClient: withFacilitatorHeader
})

/** How long a query's request may wait for a response before it counts as a transient failure. */
const QUERY_ATTEMPT_TIMEOUT = "10 seconds"

/** Up to 3 retries, from a quarter second with jittered exponential backoff: about 2 seconds in all. */
const QUERY_RETRIES = 3
const queryBackoff = Schedule.exponential("250 millis").pipe(Schedule.jittered)

/**
 * {@link makeApiClient} for queries: every request is a read, so it's safe to
 * repeat. Each attempt times out on its own, and a network failure, a timeout
 * or a transient status (408, 429, 500, 502, 503, 504) retries briefly before
 * the query fails. That covers the moments after a laptop wakes or a tab
 * returns, when the network isn't back yet. Commands keep {@link makeApiClient},
 * since repeating a write could apply it twice.
 */
export const makeQueryClient = HttpApiClient.make(Api, {
  baseUrl: location.origin,
  transformClient: flow(
    withFacilitatorHeader,
    HttpClient.timeout(QUERY_ATTEMPT_TIMEOUT),
    HttpClient.retryTransient({ schedule: queryBackoff, times: QUERY_RETRIES })
  )
})

/**
 * Turns a call's outcome into an `ActionResult`, keeping the server's error
 * message for display. The run's span keeps the failure's `_tag` as
 * `workshop.outcome`.
 */
export function toActionResult<A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<ActionResult, never, R> {
  return Effect.match(withOutcome(effect), {
    onSuccess: (): ActionResult => ({ ok: true }),
    onFailure: (error): ActionResult => ({ ok: false, error: errorMessage(error) })
  })
}

/** The words for a refused call: a refused Poll or Response by its reason, any other error by its message. */
export function errorMessage(error: unknown): string {
  if (Schema.is(InvalidPoll)(error)) {
    return invalidPollText(error.reason)
  }

  if (Schema.is(InvalidResponse)(error)) {
    return invalidResponseText(error.reason)
  }

  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
    return error.message
  }
  return "Something went wrong. Please try again."
}

/** The length of Word Cloud text, recorded on spans instead of the text. */
export const TEXT_LENGTH = "workshop.entry.length"
