import { Cause, Match, Schema } from "effect"
import type { HttpClientError } from "effect/http"

export class ApiUnreachable extends Schema.TaggedError<
  ApiUnreachable,
  { readonly brand: unique symbol }
>()(
  "ApiUnreachable",
  {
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

export const LoadError = Schema.Union([
  ApiUnreachable,
  ApiRefused,
  ApiResponseInvalid
])
export type LoadError = typeof LoadError.Type

type UnhandledFailure = HttpClientError.HttpClientError | Schema.SchemaError | {
  readonly _tag: "Unauthorized"
}

/**
 * Fetchers map unhandled failures through this so the query cache stores a
 * Failure (keeping the last Success) instead of the component dying with a
 * defect.
 */
export const toLoadError =
  (resource: string) => (error: UnhandledFailure): LoadError =>
    Match.valueTags(error, {
      Unauthorized: () => new ApiRefused({ resource, status: 401 }),
      SchemaError: () => new ApiResponseInvalid({ resource }),
      HttpClientError: ({ reason }) => fromClientFailure(reason, resource)
    })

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
