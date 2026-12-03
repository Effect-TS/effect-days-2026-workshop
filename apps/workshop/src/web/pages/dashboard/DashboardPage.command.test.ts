import { ActionFailure } from "#domain/Action"
import { assert, describe, it } from "@effect/vitest"
import { MAX_POLL_OPTIONS, MIN_POLL_OPTIONS } from "@workshop/domain"
import { Effect, Layer } from "effect"
import { HttpClient } from "effect/http"
import { makeApp } from "../../../../test/TestApp.ts"
import { ApiClient } from "../../api/services/ApiClient.ts"
import { AddMultipleChoicePoll, DashboardPageMessage } from "./DashboardPage.ts"

describe("AddMultipleChoicePoll", () => {
  it.effect("adds the Poll, or reports why the server refused it", () =>
    Effect.gen(function*() {
      const app = yield* makeApp
      const { facilitator } = yield* app.makeFacilitatorClient()
      const httpClient = yield* app.makeBrowserHttpClient
      const presentation = yield* facilitator.createPresentation({
        payload: { title: "Effect Days 2026" }
      })
      const commands = yield* Layer.build(AddMultipleChoicePoll.layer.pipe(
        Layer.provide(ApiClient.layer),
        Layer.provide(Layer.succeed(HttpClient.HttpClient, httpClient))
      ))
      const add = (options: ReadonlyArray<string>) =>
        AddMultipleChoicePoll.make({
          presentationId: presentation.id,
          question: "Tabs or spaces?",
          options
        }).effect
          .pipe(Effect.provide(commands))

      assert.deepStrictEqual(
        yield* add(["Tabs"]),
        DashboardPageMessage.FailedAddMultipleChoicePoll({
          failure: ActionFailure.InvalidPoll({
            reason: {
              _tag: "OptionCount",
              min: MIN_POLL_OPTIONS,
              max: MAX_POLL_OPTIONS
            }
          })
        })
      )
      assert.deepStrictEqual(
        yield* add(["Tabs", "Spaces"]),
        DashboardPageMessage.SucceededAddMultipleChoicePoll()
      )

      const [listed] = yield* facilitator.listPresentations()
      assert.deepStrictEqual(listed?.polls.map((poll) => poll.question), [
        "Tabs or spaces?"
      ])
    }))
})
