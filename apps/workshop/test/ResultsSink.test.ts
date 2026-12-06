import { assert, describe, it } from "@effect/vitest"
import { PollId, type ResultsSnapshot } from "@workshop/domain"
import { type Duration, Effect, Fiber, Layer, Option, Ref } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { TestClock } from "effect/testing"
import * as ResultsSink from "../src/server/ResultsSink.ts"

const URL = "https://hooks.example.com/results"

const snapshot: ResultsSnapshot = {
  pollId: PollId.make(7),
  status: "closed",
  kind: "multipleChoice",
  question: "Tabs or spaces?",
  hidden: false,
  options: [],
  entries: [],
  total: 0,
  timer: null,
  revision: 3
}

interface Sent {
  readonly method: string
  readonly url: string
  readonly body: unknown
  readonly idempotencyKey: string | undefined
}

// An HttpClient that answers every request itself, after `delay`, with
// `status`, and records what it was sent.
const TestHttpClient = (
  sent: Ref.Ref<ReadonlyArray<Sent>>,
  options: { readonly status: number; readonly delay?: Duration.Input }
) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.gen(function*() {
        const body = request.body._tag === "Uint8Array"
          ? JSON.parse(new TextDecoder().decode(request.body.body))
          : undefined
        yield* Ref.update(sent, (all) => [
          ...all,
          {
            method: request.method,
            url: request.url,
            body,
            idempotencyKey: request.headers["idempotency-key"]
          }
        ])
        if (options.delay !== undefined) {
          yield* Effect.sleep(options.delay)
        }
        return HttpClientResponse.fromWeb(
          request,
          new Response(null, { status: options.status })
        )
      })
    )
  )

const deliverWith = Effect.fnUntraced(
  function*(
    options: { readonly status: number; readonly delay?: Duration.Input }
  ) {
    const sent = yield* Ref.make<ReadonlyArray<Sent>>([])
    const sink = yield* ResultsSink.ResultsSink.pipe(
      Effect.provide(
        ResultsSink.layerWebHook(URL).pipe(
          Layer.provide(TestHttpClient(sent, options))
        )
      )
    )
    return { sent, sink }
  }
)

describe("ResultsSink.layerWebHook", () => {
  it.effect("POSTs the snapshot as JSON to the webhook URL", () =>
    Effect.gen(function*() {
      const { sent, sink } = yield* deliverWith({ status: 204 })

      yield* sink.deliver(snapshot)

      assert.deepStrictEqual(yield* Ref.get(sent), [
        { method: "POST", url: URL, body: snapshot, idempotencyKey: undefined }
      ])
    }))

  it.effect("sends the delivery's idempotency key as the Idempotency-Key header", () =>
    Effect.gen(function*() {
      const { sent, sink } = yield* deliverWith({ status: 204 })

      yield* sink.deliver(snapshot, { idempotencyKey: "key-1" })

      assert.strictEqual((yield* Ref.get(sent))[0]?.idempotencyKey, "key-1")
    }))

  it.effect("fails with ResultsDeliveryFailed when the webhook answers 500", () =>
    Effect.gen(function*() {
      const { sink } = yield* deliverWith({ status: 500 })

      const error = yield* Effect.flip(sink.deliver(snapshot))

      assert.strictEqual(error._tag, "ResultsDeliveryFailed")
      assert.strictEqual(error.pollId, snapshot.pollId)
    }))

  it.effect("gives up on an attempt after DELIVERY_TIMEOUT", () =>
    Effect.gen(function*() {
      const { sent, sink } = yield* deliverWith({
        status: 204,
        delay: "1500 millis"
      })

      const fiber = yield* Effect.forkChild(Effect.flip(sink.deliver(snapshot)))
      yield* TestClock.adjust(ResultsSink.DELIVERY_TIMEOUT)
      const error = yield* Fiber.join(fiber)

      assert.strictEqual(error._tag, "ResultsDeliveryFailed")
      // The webhook still got the request: a timeout says nothing about
      // whether it was stored.
      assert.strictEqual((yield* Ref.get(sent)).length, 1)
    }))
})

describe("ResultsSink.layerFromUrl", () => {
  it.effect("logs the results when no webhook URL is configured", () =>
    Effect.gen(function*() {
      const sent = yield* Ref.make<ReadonlyArray<Sent>>([])
      const sink = yield* ResultsSink.ResultsSink.pipe(
        Effect.provide(
          ResultsSink.layerFromUrl(Option.none()).pipe(
            Layer.provide(TestHttpClient(sent, { status: 204 }))
          )
        )
      )

      yield* sink.deliver(snapshot)

      assert.strictEqual((yield* Ref.get(sent)).length, 0)
    }))
})
