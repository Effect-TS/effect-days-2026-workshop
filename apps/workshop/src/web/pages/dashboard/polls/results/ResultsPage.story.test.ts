import { Action, ActionFailure } from "#domain/Action"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { Story } from "effect/ui/testing"
import { favouriteId, results } from "../../../../testing/Samples.ts"
import {
  ActivatePoll,
  ClosePoll,
  HideEntry,
  ResultsPageMessage,
  ResultsPageNoDeps,
  RevealResults
} from "./ResultsPage.ts"

const offline = ActionFailure.Refused({ message: "You are offline" })
const props = { pollId: favouriteId }

describe("ResultsPage", () => {
  it.effect("follows the Poll's results", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(ResultsPageNoDeps, props)
      assert.deepStrictEqual(s.queryInfo.map(({ args }) => args), [{
        pollId: favouriteId
      }])
      s.loaded("results", Option.some(results()))
    }))

  it.effect("runs each action on its Poll, disabling the buttons until it settles", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(ResultsPageNoDeps, props)
      s.loaded("results", Option.some(results()))
      const cases = [
        [
          ResultsPageMessage.ClickedActivate(),
          ActivatePoll.make(props),
          ResultsPageMessage.SucceededActivatePoll()
        ],
        [
          ResultsPageMessage.ClickedClose(),
          ClosePoll.make(props),
          ResultsPageMessage.SucceededClosePoll()
        ],
        [
          ResultsPageMessage.ClickedHide({ text: "fun" }),
          HideEntry.make({ pollId: favouriteId, text: "fun" }),
          ResultsPageMessage.SucceededHideEntry()
        ],
        [
          ResultsPageMessage.ClickedReveal(),
          RevealResults.make(props),
          ResultsPageMessage.SucceededRevealResults()
        ]
      ] as const
      for (const [clicked, command, succeeded] of cases) {
        s.send(clicked).expectExact(command)
        assert.deepStrictEqual(s.model.action, Action.Running())
        s.resolve(command, succeeded)
        assert.deepStrictEqual(s.model.action, Action.Idle())
      }
    }))

  it.effect("shows why an action failed until the next one starts", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(ResultsPageNoDeps, props)
      s.loaded("results", Option.some(results()))
      const cases = [
        [
          ResultsPageMessage.ClickedActivate(),
          ActivatePoll,
          ResultsPageMessage.FailedActivatePoll({ failure: offline })
        ],
        [
          ResultsPageMessage.ClickedClose(),
          ClosePoll,
          ResultsPageMessage.FailedClosePoll({ failure: offline })
        ],
        [
          ResultsPageMessage.ClickedHide({ text: "fun" }),
          HideEntry,
          ResultsPageMessage.FailedHideEntry({ failure: offline })
        ],
        [
          ResultsPageMessage.ClickedReveal(),
          RevealResults,
          ResultsPageMessage.FailedRevealResults({ failure: offline })
        ]
      ] as const
      for (const [clicked, command, failed] of cases) {
        s.send(clicked)
        assert.deepStrictEqual(s.model.action, Action.Running())
        s.resolve(command, failed)
        assert.deepStrictEqual(
          s.model.action,
          Action.Failed({ failure: offline })
        )
      }
    }))

  it("always settles, whatever order the clicks and results come in", () => {
    const settles = <A, B>(succeeded: A, failed: B) => ({
      success: [succeeded, failed]
    })
    const { states } = Story.explore(ResultsPageNoDeps, props, {
      messages: [
        ResultsPageMessage.ClickedActivate(),
        ResultsPageMessage.ClickedClose(),
        ResultsPageMessage.ClickedReveal()
      ],
      commands: [
        [
          ActivatePoll,
          settles(
            ResultsPageMessage.SucceededActivatePoll(),
            ResultsPageMessage.FailedActivatePoll({ failure: offline })
          )
        ],
        [
          ClosePoll,
          settles(
            ResultsPageMessage.SucceededClosePoll(),
            ResultsPageMessage.FailedClosePoll({ failure: offline })
          )
        ],
        [
          RevealResults,
          settles(
            ResultsPageMessage.SucceededRevealResults(),
            ResultsPageMessage.FailedRevealResults({ failure: offline })
          )
        ]
      ],
      invariant: (story) =>
        story.pending.length > 0 || !Action.is("Running")(story.model.action),
      depth: 5
    })
    assert.isAbove(states, 1)
  })
})
