import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { Html } from "effect/ui/html"

const FALLBACK_MESSAGE =
  "Something went wrong loading this page. Reload to try again."

export function matchLoadable<
  A,
  E extends { readonly message: string },
  X,
  Y,
  Z
>(
  result: AsyncResult.AsyncResult<A, E>,
  cases: {
    readonly onLoading: () => X
    readonly onFailure: (message: string) => Y
    readonly onValue: (
      value: A,
      maybeRefreshFailure: Option.Option<string>
    ) => Z
  }
): X | Y | Z {
  const maybeFailure = failureMessage(result)

  return Option.match(AsyncResult.value(result), {
    onSome: (value) => cases.onValue(value, maybeFailure),
    onNone: () =>
      Option.match(maybeFailure, {
        onNone: () => cases.onLoading(),
        onSome: (message) => cases.onFailure(message)
      })
  })
}

export function refreshFailure<A, E extends { readonly message: string }>(
  result: AsyncResult.AsyncResult<A, E>
): Option.Option<string> {
  return Option.isSome(AsyncResult.value(result))
    ? failureMessage(result)
    : Option.none()
}

export function failureMessage<A, E extends { readonly message: string }>(
  result: AsyncResult.AsyncResult<A, E>
): Option.Option<string> {
  if (!AsyncResult.isFailure(result)) {
    return Option.none()
  }

  return Option.match(AsyncResult.error(result), {
    onSome: (error) => Option.some(error.message),
    onNone: () => Option.some(FALLBACK_MESSAGE)
  })
}

export const staleText = (message: string): string =>
  `${message} Showing what last loaded.`

export const staleBanner = <M>(
  h: Html.H<M>,
  maybeMessage: Option.Option<string>
) =>
  Option.match(maybeMessage, {
    onNone: () => null,
    onSome: (message) =>
      h.p
        .class(
          "shrink-0 border-b border-destructive/30 bg-destructive/10 px-7 py-2 text-[13px] text-destructive"
        )
        .attr("role", "status")
        .children(staleText(message))
  })
