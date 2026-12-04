import { assert, describe, it } from "@effect/vitest"
import { Context, Effect, Layer, Stream } from "effect"
import { HttpClient } from "effect/http"
import { TestClock } from "effect/testing"
import * as TestApp from "../../../test/TestApp.ts"
import { ApiClient } from "./ApiClient.ts"
import { LiveStream } from "./LiveStream.ts"

const makeLive = Effect.fnUntraced(function*(
  app: Effect.Success<typeof TestApp.makeApp>
) {
  const httpClient = yield* app.makeBrowserHttpClient

  const services = yield* Layer.build(
    LiveStream.layer.pipe(
      Layer.provide(ApiClient.layer),
      Layer.provide(Layer.succeed(HttpClient.HttpClient, httpClient))
    )
  )

  return Context.get(services, LiveStream)
})

// Past the server's batch window and the first reconnect's backoff.
const reconnect = Effect.gen(function*() {
  yield* TestApp.settle
  yield* TestClock.adjust("2 seconds")
  yield* TestApp.delivered
})

describe("Live streams", () => {
  it.effect("a Poll's live results end once the Poll is deleted, instead of reconnecting", () =>
    Effect.gen(function*() {
      const app = yield* TestApp.makeApp
      const { facilitator } = yield* app.makeFacilitatorClient()
      const live = yield* makeLive(app)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      const reading = yield* Stream.runCollect(live.poll(poll.id)).pipe(
        Effect.forkScoped
      )
      yield* TestApp.delivered

      yield* facilitator.deletePoll({ params: { pollId: poll.id } })
      yield* reconnect

      const ended = reading.pollUnsafe()
      assert.isDefined(ended)
      assert.deepStrictEqual(
        ended._tag === "Success"
          ? ended.value.map((snapshot) => snapshot.question)
          : ended._tag,
        ["Tabs or spaces?"]
      )
    }))

  it.effect("a Presentation's live Presenter snapshots end once it is deleted, instead of reconnecting", () =>
    Effect.gen(function*() {
      const app = yield* TestApp.makeApp
      const { facilitator } = yield* app.makeFacilitatorClient()
      const live = yield* makeLive(app)
      const presentation = yield* facilitator.createPresentation({
        payload: { title: "Later" }
      })
      const reading = yield* Stream.runCollect(
        live.presentation(presentation.id)
      ).pipe(Effect.forkScoped)
      yield* TestApp.delivered

      yield* facilitator.deletePresentation({
        params: { presentationId: presentation.id }
      })
      yield* reconnect

      const ended = reading.pollUnsafe()
      assert.isDefined(ended)
      assert.strictEqual(ended._tag, "Success")
    }))
})
