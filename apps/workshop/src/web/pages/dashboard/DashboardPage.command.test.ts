import { ActionFailure } from "#domain/Action"
import { assert, describe, it, layer } from "@effect/vitest"
import {
  MAX_POLL_OPTIONS,
  MIN_POLL_OPTIONS,
  type PollId
} from "@workshop/domain"
import { Context, Effect, Layer, Ref } from "effect"
import { HttpClient } from "effect/http"
import { makeApp } from "../../../../test/TestApp.ts"
import { ApiClient } from "../../api/services/ApiClient.ts"
import { PollControls } from "../../presentations/services/PollControls.ts"
import { favouriteId } from "../../testing/Samples.ts"
import {
  ActivatePoll,
  AddMultipleChoicePoll,
  ClosePoll,
  DashboardPageMessage
} from "./DashboardPage.ts"

/** The Poll controls the Commands asked for, in order. */
class ControlLog
  extends Context.Service<ControlLog, Ref.Ref<ReadonlyArray<string>>>()(
    "test/ControlLog"
  )
{
  static readonly layer = Layer.effect(
    ControlLog,
    Ref.make<ReadonlyArray<string>>([])
  )
}

const refused = ActionFailure.Refused({ message: "Poll not found" })

/** An in-memory `PollControls` that records each call and refuses to close a Poll. */
const PollControlsFake = Layer.effect(
  PollControls,
  Effect.gen(function*() {
    const log = yield* ControlLog
    const record = (call: string) =>
      Ref.update(log, (calls) => [...calls, call])

    return PollControls.of({
      activate: Effect.fnUntraced(function*(pollId: PollId) {
        yield* record(`activate ${pollId}`)
      }),
      close: Effect.fnUntraced(function*(pollId: PollId) {
        yield* record(`close ${pollId}`)

        return yield* Effect.fail(refused)
      }),
      revealResults: Effect.fnUntraced(function*(pollId: PollId) {
        yield* record(`reveal ${pollId}`)
      }),
      hideEntry: Effect.fnUntraced(
        function*(
          { pollId, text }: { readonly pollId: PollId; readonly text: string }
        ) {
          yield* record(`hide ${pollId} ${text}`)
        }
      )
    })
  })
)

layer(
  Layer.mergeAll(ActivatePoll.layer, ClosePoll.layer).pipe(
    Layer.provide(PollControlsFake),
    Layer.provideMerge(ControlLog.layer)
  ),
  { buildPerTest: true }
)("Poll controls", (it) => {
  it.effect("report each outcome as the Dashboard's own message", () =>
    Effect.gen(function*() {
      assert.deepStrictEqual(
        yield* ActivatePoll.make({ pollId: favouriteId }).effect,
        DashboardPageMessage.SucceededActivatePoll()
      )
      assert.deepStrictEqual(
        yield* ClosePoll.make({ pollId: favouriteId }).effect,
        DashboardPageMessage.FailedClosePoll({ failure: refused })
      )
      assert.deepStrictEqual(yield* Ref.get(yield* ControlLog), [
        `activate ${favouriteId}`,
        `close ${favouriteId}`
      ])
    }))
})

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
