import { ActionFailure } from "#domain/Action"
import { assert, describe, it } from "@effect/vitest"
import { PollId } from "@workshop/domain"
import { Effect, Layer } from "effect"
import { HttpClient } from "effect/http"
import { makeApp } from "../../../test/TestApp.ts"
import { ApiClient } from "../api/services/ApiClient.ts"
import {
  ActivatePoll,
  ClosePoll,
  HideEntry,
  RevealResults
} from "./PollActions.ts"

describe("Poll actions", () => {
  it.effect("succeed with what the server sent back, or fail with why it refused", () =>
    Effect.gen(function*() {
      const app = yield* makeApp
      const { facilitator } = yield* app.makeFacilitatorClient()
      const httpClient = yield* app.makeBrowserHttpClient
      const presentation = yield* facilitator.createPresentation({
        payload: { title: "Effect Days 2026" }
      })
      const poll = yield* facilitator.addWordCloudPoll({
        params: { presentationId: presentation.id },
        payload: { question: "One word for Effect?" }
      })
      const commands = yield* Layer.build(
        Layer.mergeAll(
          ActivatePoll.layer,
          ClosePoll.layer,
          HideEntry.layer,
          RevealResults.layer
        ).pipe(
          Layer.provide(ApiClient.layer),
          Layer.provide(Layer.succeed(HttpClient.HttpClient, httpClient))
        )
      )
      yield* facilitator.setHiddenResults({
        params: { pollId: poll.id },
        payload: { hiddenResults: true }
      })

      const activated = yield* ActivatePoll.make({ pollId: poll.id }).effect
        .pipe(Effect.provide(commands))
      assert.strictEqual(activated.status, "active")

      const revealed = yield* RevealResults.make({ pollId: poll.id }).effect
        .pipe(Effect.provide(commands))
      assert.strictEqual(revealed.resultsVisibility, "revealed")

      const results = yield* HideEntry.make({ pollId: poll.id, text: "typed" })
        .effect.pipe(Effect.provide(commands))
      assert.strictEqual(results.pollId, poll.id)

      const closed = yield* ClosePoll.make({ pollId: poll.id }).effect.pipe(
        Effect.provide(commands)
      )
      assert.strictEqual(closed.status, "closed")

      const refused = yield* ClosePoll.make({ pollId: PollId.make(999) }).effect
        .pipe(Effect.flip, Effect.provide(commands))
      assert.deepStrictEqual(
        refused,
        ActionFailure.Refused({ message: "That Poll doesn't exist." })
      )
    }))
})
