import { assert, describe, it } from "@effect/vitest"
import { Cause, Effect, Option, Schema } from "effect"
import {
  HttpClientError,
  HttpClientRequest,
  HttpClientResponse
} from "effect/http"
import { AsyncResult } from "effect/reactivity"
import {
  matchLoadable,
  refreshFailure
} from "../src/web/components/Loadable.ts"
import {
  ApiRefused,
  ApiResponseInvalid,
  ApiUnreachable,
  type LoadError,
  toLoadError
} from "../src/web/domain/LoadErrors.ts"

const request = HttpClientRequest.get("http://localhost/presentations")
const toError = toLoadError("the Presentations")

describe("Query load errors", () => {
  it("a network failure is ApiUnreachable, and a timeout says so", () => {
    const network = toError(
      new HttpClientError.HttpClientError({
        reason: new HttpClientError.TransportError({ request })
      })
    )
    assert.instanceOf(network, ApiUnreachable)
    assert.strictEqual(
      network.message,
      "Couldn't reach the Workshop to load the Presentations. Check your connection."
    )

    const timedOut = toError(
      new HttpClientError.HttpClientError({
        reason: new HttpClientError.TransportError({
          request,
          cause: new Cause.TimeoutError()
        })
      })
    )
    assert.strictEqual(
      timedOut.message,
      "The Workshop took too long to send the Presentations. Check your connection."
    )
  })

  it("an error status is ApiRefused with its status in the message", () => {
    const response = HttpClientResponse.fromWeb(
      request,
      new Response(null, { status: 503 })
    )
    const refused = toError(
      new HttpClientError.HttpClientError({
        reason: new HttpClientError.StatusCodeError({ request, response })
      })
    )
    assert.instanceOf(refused, ApiRefused)
    assert.strictEqual(
      refused.message,
      "The Workshop server failed while loading the Presentations (HTTP 503). Try again shortly."
    )
  })

  it("the API's Unauthorized asks to sign in again", () => {
    const refused = toError({ _tag: "Unauthorized" })
    assert.strictEqual(
      refused.message,
      "You're not signed in, so the Presentations couldn't load. Reload the page to sign in again."
    )
  })

  it("an unreadable response is ApiResponseInvalid", () => {
    const invalid = toError(
      Effect.runSync(Effect.flip(Schema.decodeUnknownEffect(Schema.String)(1)))
    )
    assert.instanceOf(invalid, ApiResponseInvalid)
    assert.strictEqual(
      invalid.message,
      "The Workshop sent the Presentations in a form this page can't read. Reload the page."
    )
  })
})

describe("Stale-while-revalidate rendering", () => {
  const unreachable = new ApiUnreachable({
    resource: "the Presentations",
    timedOut: false
  })
  const render = (result: AsyncResult.AsyncResult<string, LoadError>) =>
    matchLoadable(result, {
      onLoading: () => "loading",
      onFailure: (message) => `failed: ${message}`,
      onValue: (value, maybeFailure) =>
        Option.match(maybeFailure, {
          onNone: () => value,
          onSome: (failure) => `${value} (stale: ${failure})`
        })
    })

  it("shows loading, then the value", () => {
    assert.strictEqual(render(AsyncResult.initial(true)), "loading")
    assert.strictEqual(render(AsyncResult.success("loaded")), "loaded")
  })

  it("shows the error's message when nothing has loaded", () => {
    assert.strictEqual(
      render(AsyncResult.fail(unreachable)),
      `failed: ${unreachable.message}`
    )
  })

  it("keeps the last value through a failed refetch, with the failure alongside", () => {
    const failed = AsyncResult.fail<LoadError, string>(unreachable, {
      previousSuccess: Option.some(AsyncResult.success("loaded"))
    })
    assert.strictEqual(render(failed), `loaded (stale: ${unreachable.message})`)
    assert.deepStrictEqual(AsyncResult.value(failed), Option.some("loaded"))
    assert.deepStrictEqual(
      refreshFailure(failed),
      Option.some(unreachable.message)
    )
  })

  it("keeps the last value while a refetch runs", () => {
    const refetching = AsyncResult.success<string, LoadError>("loaded", {
      waiting: true
    })
    assert.strictEqual(render(refetching), "loaded")
    assert.deepStrictEqual(refreshFailure(refetching), Option.none())
  })
})
