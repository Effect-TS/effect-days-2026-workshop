import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { Html } from "effect/ui/html"

/** Shown for a failure without a typed error, such as an interrupt. */
const FALLBACK_MESSAGE = "Something went wrong loading this page. Reload to try again."

/**
 * Renders a query's result stale-while-revalidate: once anything has loaded,
 * the page keeps showing it, through refetches and failed refetches alike.
 *
 * - `onLoading`: nothing has loaded yet, and the first fetch is running.
 * - `onFailure`: nothing has loaded, and the fetch failed. Gets the error's message.
 * - `onValue`: the newest value that loaded. `refreshFailure` is the message
 *   of the refetch that just failed, while the value shown is stale, else `null`.
 */
export function matchLoadable<A, E extends { readonly message: string }, X, Y, Z>(
  result: AsyncResult.AsyncResult<A, E>,
  cases: {
    readonly onLoading: () => X
    readonly onFailure: (message: string) => Y
    readonly onValue: (value: A, refreshFailure: string | null) => Z
  }
): X | Y | Z {
  const failure = failureMessage(result)
  return Option.match(AsyncResult.value(result), {
    onSome: (value) => cases.onValue(value, failure),
    onNone: () => (failure === null ? cases.onLoading() : cases.onFailure(failure))
  })
}

/** The newest value that loaded, kept through failed refetches, or `null` before anything has. */
export function latestValue<A, E>(result: AsyncResult.AsyncResult<A, E>): A | null {
  return AsyncResult.getOrElse(result, () => null)
}

/** The message of a failed refetch while an earlier value is still shown, else `null`. */
export function refreshFailure<A, E extends { readonly message: string }>(
  result: AsyncResult.AsyncResult<A, E>
): string | null {
  return Option.isSome(AsyncResult.value(result)) ? failureMessage(result) : null
}

/** The message of a failed result, or `null` when it didn't fail. */
export function failureMessage<A, E extends { readonly message: string }>(
  result: AsyncResult.AsyncResult<A, E>
): string | null {
  if (!AsyncResult.isFailure(result)) return null
  return Option.match(AsyncResult.error(result), {
    onSome: (error) => error.message,
    onNone: () => FALLBACK_MESSAGE
  })
}

/** A refetch's failure `message`, explaining that the page shows what last loaded. */
export const staleText = (message: string): string => `${message} Showing what last loaded.`

/**
 * The Facilitator pages' banner over stale data: the last refetch failed,
 * so what's shown may be out of date. It clears once a refetch succeeds.
 */
export const StaleBanner = <M>(h: Html.H<M>, message: string) =>
  h.p
    .class("shrink-0 border-b border-destructive/30 bg-destructive/10 px-7 py-2 text-[13px] text-destructive")
    .attr("role", "status")
    .children(staleText(message))
