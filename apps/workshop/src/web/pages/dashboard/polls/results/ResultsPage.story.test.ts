import { ActionFailure } from "#domain/Action"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { Story } from "effect/ui/testing"
import {
  ActivatePoll,
  ClosePoll,
  HideEntry,
  RevealResults
} from "../../../../presentations/PollActions.ts"
import { issuedWith } from "../../../../testing/Pending.ts"
import { favourite, favouriteId, results } from "../../../../testing/Samples.ts"
import { ResultsPageMessage, ResultsPageNoDeps } from "./ResultsPage.ts"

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

  it.effect("runs each action on its Poll, reporting nothing when it succeeds", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(ResultsPageNoDeps, props)
      s.loaded("results", Option.some(results()))

      s.send(ResultsPageMessage.ClickedActivate())
        .expectExact(ActivatePoll)
        .check(issuedWith(props))
        .resolve(ActivatePoll, { ...favourite, status: "active" })
        .send(ResultsPageMessage.ClickedClose())
        .expectExact(ClosePoll)
        .check(issuedWith(props))
        .resolve(ClosePoll, { ...favourite, status: "closed" })
        .send(ResultsPageMessage.ClickedHide({ text: "fun" }))
        .expectExact(HideEntry)
        .check(issuedWith({ pollId: favouriteId, text: "fun" }))
        .resolve(HideEntry, results())
        .send(ResultsPageMessage.ClickedReveal())
        .expectExact(RevealResults)
        .check(issuedWith(props))
        .resolve(RevealResults, { ...favourite, resultsVisibility: "revealed" })
      assert.deepStrictEqual(s.model.maybeFailure, Option.none())
    }))

  it.effect("shows why an action failed until the next one starts", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(ResultsPageNoDeps, props)
      s.loaded("results", Option.some(results()))
      const cases = [
        [ResultsPageMessage.ClickedActivate(), ActivatePoll],
        [ResultsPageMessage.ClickedClose(), ClosePoll],
        [ResultsPageMessage.ClickedHide({ text: "fun" }), HideEntry],
        [ResultsPageMessage.ClickedReveal(), RevealResults]
      ] as const
      for (const [clicked, command] of cases) {
        s.send(clicked)
        assert.deepStrictEqual(s.model.maybeFailure, Option.none())
        s.fail(command, offline)
        assert.deepStrictEqual(s.model.maybeFailure, Option.some(offline))
      }
    }))

  it("shows a failure only once an action reports one, whatever order the clicks and results come in", () => {
    const { states } = Story.explore(ResultsPageNoDeps, props, {
      messages: [
        ResultsPageMessage.ClickedActivate(),
        ResultsPageMessage.ClickedClose(),
        ResultsPageMessage.ClickedReveal()
      ],
      commands: [
        [ActivatePoll, { success: [favourite], error: [offline] }],
        [ClosePoll, { success: [favourite], error: [offline] }],
        [RevealResults, { success: [favourite], error: [offline] }]
      ],
      transition: ({ after, before, message }) =>
        ResultsPageMessage.is("FailedPollAction")(message) ||
        Option.isNone(after.maybeFailure) ||
        Option.isSome(before.maybeFailure),
      depth: 5
    })
    assert.isAbove(states, 1)
  })
})
