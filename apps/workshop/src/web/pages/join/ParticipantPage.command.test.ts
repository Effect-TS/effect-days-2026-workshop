import { ActionFailure } from "#domain/Action"
import { assert, describe, it } from "@effect/vitest"
import { MAX_ENTRY_LENGTH } from "@workshop/domain"
import { Effect, Layer, Option } from "effect"
import { HttpClient } from "effect/http"
import { makeApp, TEST_JOIN_CODE } from "../../../../test/TestApp.ts"
import { ApiClient } from "../../api/services/ApiClient.ts"
import { ParticipantWrites } from "../../participants/services/ParticipantWrites.ts"
import { ResultsWrites } from "../../results/services/ResultsWrites.ts"
import {
  JoinWithCode,
  ParticipantPageMessage,
  Respond
} from "./ParticipantPage.ts"

/**
 * The page's Commands as the page provides them, over the real API in-process
 * (`test/TestApp.ts`) instead of the network: one device, with its own
 * cookies. Also returns a Facilitator's client, to set up Polls.
 */
const participantDevice = Effect.gen(function*() {
  const app = yield* makeApp
  const { facilitator } = yield* app.makeFacilitatorClient()
  const httpClient = yield* app.makeBrowserHttpClient
  const context = yield* Layer.build(
    Layer.mergeAll(JoinWithCode.layer, Respond.layer).pipe(
      Layer.provideMerge(
        Layer.mergeAll(ParticipantWrites.layer, ResultsWrites.layer)
      ),
      Layer.provide(ApiClient.layer),
      Layer.provide(Layer.succeed(HttpClient.HttpClient, httpClient))
    )
  )

  return { facilitator, provide: Effect.provide(context) }
})

/** A Presentation with one Poll of each kind. */
const seed = Effect.fnUntraced(
  function*(
    facilitator: Effect.Success<typeof participantDevice>["facilitator"]
  ) {
    const presentation = yield* facilitator.createPresentation({
      payload: { title: "Effect Days 2026" }
    })
    const choice = yield* facilitator.addMultipleChoicePoll({
      params: { presentationId: presentation.id },
      payload: {
        question: "Do you use Effect at work?",
        options: ["Yes", "No"]
      }
    })
    const words = yield* facilitator.addWordCloudPoll({
      params: { presentationId: presentation.id },
      payload: { question: "One word for Effect?" }
    })

    return { choice, words }
  }
)

describe("JoinWithCode", () => {
  it.effect("joins with the Join Code and refuses any other", () =>
    Effect.gen(function*() {
      const { provide } = yield* participantDevice
      assert.deepStrictEqual(
        yield* provide(JoinWithCode.make({ joinCode: "nope" }).effect),
        ParticipantPageMessage.FailedJoinWithCode()
      )
      assert.deepStrictEqual(
        yield* provide(JoinWithCode.make({ joinCode: TEST_JOIN_CODE }).effect),
        ParticipantPageMessage.SucceededJoinWithCode()
      )
    }))
})

describe("Respond", () => {
  it.effect("sets the Response and remembers the snapshot the server sent back", () =>
    Effect.gen(function*() {
      const { facilitator, provide } = yield* participantDevice
      const { choice } = yield* seed(facilitator)
      yield* facilitator.activatePoll({ params: { pollId: choice.id } })
      yield* provide(JoinWithCode.make({ joinCode: TEST_JOIN_CODE }).effect)

      const optionId = choice.options[1]!.id
      const snapshot = yield* provide(
        Respond.make({ pollId: choice.id, response: { optionId } }).effect
      )
      assert.deepStrictEqual(snapshot.response, {
        pollId: choice.id,
        optionId,
        text: null
      })

      const writes = yield* provide(
        ParticipantWrites.useSync((writes) => writes)
      )
      assert.deepStrictEqual(
        writes.serverResponse(),
        Option.some({ pollId: choice.id, optionId, text: null })
      )
    }))

  it.effect("fails with why the server refused it", () =>
    Effect.gen(function*() {
      const { facilitator, provide } = yield* participantDevice
      const { choice, words } = yield* seed(facilitator)
      yield* provide(JoinWithCode.make({ joinCode: TEST_JOIN_CODE }).effect)

      // Not active yet.
      const notActive = yield* provide(
        Effect.flip(
          Respond.make({
            pollId: choice.id,
            response: { optionId: choice.options[0]!.id }
          }).effect
        )
      )
      assert.isTrue(ActionFailure.is("Refused")(notActive))

      yield* facilitator.activatePoll({ params: { pollId: words.id } })
      const tooLong = yield* provide(
        Effect.flip(
          Respond.make({
            pollId: words.id,
            response: { text: "x".repeat(MAX_ENTRY_LENGTH + 1) }
          }).effect
        )
      )
      assert.deepStrictEqual(
        tooLong,
        ActionFailure.InvalidResponse({
          reason: { _tag: "EntryLength", max: MAX_ENTRY_LENGTH }
        })
      )
    }))
})
