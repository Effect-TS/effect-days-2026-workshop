/**
 * Why a query couldn't load, as typed errors the pages can show.
 *
 * A query's fetcher maps every failure it doesn't handle itself into one of
 * these, so the query cache stores it as a Failure (keeping the last Success)
 * instead of the component dying with a defect. Each error builds its
 * user-facing `message` from its own fields.
 */
import { Cause, Match, Schema } from "effect"
import type { HttpClientError } from "effect/http"

/** The request never got a response: the network is down, the server is unreachable, or it took too long. */
export class ApiUnreachable extends Schema.TaggedError<
  ApiUnreachable,
  { readonly brand: unique symbol }
>()(
  "ApiUnreachable",
  {
    /** What was loading, as a noun phrase, e.g. "the Presentations". */
    resource: Schema.String,
    timedOut: Schema.Boolean
  }
) {
  override get message(): string {
    return this.timedOut
      ? `The Workshop took too long to send ${this.resource}. Check your connection.`
      : `Couldn't reach the Workshop to load ${this.resource}. Check your connection.`
  }
}

/** The server answered with an error status. */
export class ApiRefused
  extends Schema.TaggedError<ApiRefused, { readonly brand: unique symbol }>()(
    "ApiRefused",
    {
      resource: Schema.String,
      status: Schema.Int
    }
  )
{
  override get message(): string {
    if (this.status === 401 || this.status === 403) {
      return `You're not signed in, so ${this.resource} couldn't load. Reload the page to sign in again.`
    } else if (this.status >= 500) {
      return `The Workshop server failed while loading ${this.resource} (HTTP ${this.status}). Try again shortly.`
    } else {
      return `The Workshop refused to send ${this.resource} (HTTP ${this.status}).`
    }
  }
}

/**
 * The response wasn't what this page expects: a deploy changed the API, or a
 * sign-in page answered instead of the API.
 */
export class ApiResponseInvalid extends Schema.TaggedError<
  ApiResponseInvalid,
  { readonly brand: unique symbol }
>()(
  "ApiResponseInvalid",
  {
    resource: Schema.String
  }
) {
  override get message(): string {
    return `The Workshop sent ${this.resource} in a form this page can't read. Reload the page.`
  }
}

/** Any reason a query couldn't load. */
export const LoadError = Schema.Union([
  ApiUnreachable,
  ApiRefused,
  ApiResponseInvalid
])
export type LoadError = typeof LoadError.Type

/** A client failure a fetcher left unhandled: transport and decoding failures, and the API's `Unauthorized`. */
type UnhandledFailure = HttpClientError.HttpClientError | Schema.SchemaError | {
  readonly _tag: "Unauthorized"
}

/** Maps a failure loading `resource` (e.g. "the Presentations") to the {@link LoadError} that explains it. */
export const toLoadError =
  (resource: string) => (error: UnhandledFailure): LoadError =>
    Match.valueTags(error, {
      Unauthorized: () => new ApiRefused({ resource, status: 401 }),
      SchemaError: () => new ApiResponseInvalid({ resource }),
      HttpClientError: ({ reason }) => fromClientFailure(reason, resource)
    })

/** A transport failure or an error status, by its reason; any other reason means the response couldn't be read. */
const fromClientFailure = (
  reason: HttpClientError.HttpClientErrorReason,
  resource: string
): LoadError =>
  Match.value(reason).pipe(
    Match.tag(
      "TransportError",
      (transport) =>
        new ApiUnreachable({
          resource,
          timedOut: Cause.isTimeoutError(transport.cause)
        })
    ),
    Match.tag("StatusCodeError", (status) =>
      new ApiRefused({ resource, status: status.response.status })),
    Match.orElse(() =>
      new ApiResponseInvalid({ resource })
    )
  )
