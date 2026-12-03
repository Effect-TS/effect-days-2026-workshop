import { ClosePoll, HideEntry, RevealResults } from "#commands"
import { ActionFailure } from "#domain"
import { assert, describe, it } from "@effect/vitest"
import type { PresenterSnapshot } from "@workshop/domain"
import { Effect, Option } from "effect"
import { Component } from "effect/ui"
import { Story } from "effect/ui/testing"
import { issuedWith } from "../../../../testing/Pending.ts"
import {
  favourite,
  favouriteId,
  presentation,
  presentationId,
  presenter,
  results,
  wordResults,
  wordsId
} from "../../../../testing/Samples.ts"
import { EnterFullScreen, StepPoll } from "./commands.ts"
import { PresenterPageMessage } from "./definition.ts"
import { PresenterPageNoDeps } from "./PresenterPage.ts"

const offline = ActionFailure.Refused({ message: "You are offline" })

/** The document's keydown listener, which holds the Presenter's shortcuts. */
const keys = "effect/ui/html/document:\"keydown\""

/** The Presenter View with `snapshot` live: the join screen unless it has an Active Poll. */
const presenting = Effect.fnUntraced(
  function*(snapshot: PresenterSnapshot = presenter()) {
    const s = yield* Story.make(PresenterPageNoDeps, { presentationId })

    return s.loaded("presentations", [presentation]).loaded(
      "presenter",
      Option.some(snapshot)
    )
  }
)

describe("PresenterPage", () => {
  it.effect("listens for its keyboard shortcuts on the document", () =>
    Effect.gen(function*() {
      const s = yield* presenting()
      assert.deepStrictEqual(s.subscriptions, [keys])
    }))

  describe("the arrows", () => {
    it.effect("go from the join screen to the first Poll", () =>
      Effect.gen(function*() {
        const s = yield* presenting()
        s.subscription(keys, PresenterPageMessage.PressedNext())
          .expectExact(StepPoll)
          .check(issuedWith({
            direction: "next",
            maybeFrom: Option.none(),
            to: favouriteId
          }))
          .resolve(StepPoll, Component.noop)
        assert.deepStrictEqual(s.model.maybeLastShown, Option.some(favouriteId))
      }))

    it.effect("step from the Poll on screen, and stop at either end", () =>
      Effect.gen(function*() {
        const s = yield* presenting(presenter({ activePoll: results() }))
        // The live snapshot showed the first Poll.
        assert.deepStrictEqual(s.model.maybeLastShown, Option.some(favouriteId))

        s.subscription(keys, PresenterPageMessage.PressedPrevious())
          .expectNone()
          .subscription(keys, PresenterPageMessage.PressedNext())
          .expectExact(StepPoll)
          .check(issuedWith({
            direction: "next",
            maybeFrom: Option.some(favouriteId),
            to: wordsId
          }))
          .resolve(StepPoll, Component.noop)
          .loaded(
            "presenter",
            Option.some(presenter({ activePoll: wordResults(), revision: 7 }))
          )
          .subscription(keys, PresenterPageMessage.PressedNext())
          .expectNone()
          .subscription(keys, PresenterPageMessage.PressedPrevious())
          .expectExact(StepPoll)
          .check(issuedWith({
            direction: "previous",
            maybeFrom: Option.some(wordsId),
            to: favouriteId
          }))
          .resolve(StepPoll, Component.noop)
      }))

    it.effect("go on from the Poll last shown after J went back to the join screen", () =>
      Effect.gen(function*() {
        const s = yield* presenting(presenter({ activePoll: results() }))
        s.subscription(keys, PresenterPageMessage.PressedClose())
          .expectExact(ClosePoll)
          .check(issuedWith({ pollId: favouriteId }))
          .resolve(ClosePoll, { ...favourite, status: "closed" })
          .loaded("presenter", Option.some(presenter({ revision: 8 })))
          .subscription(keys, PresenterPageMessage.PressedNext())
          .expectExact(StepPoll)
          .check(issuedWith({
            direction: "next",
            maybeFrom: Option.some(favouriteId),
            to: wordsId
          }))
          .resolve(StepPoll, Component.noop)
      }))

    it.effect("show why a step failed until the next action", () =>
      Effect.gen(function*() {
        const s = yield* presenting()
        s.subscription(keys, PresenterPageMessage.PressedNext())
          .fail(StepPoll, offline)
        assert.deepStrictEqual(s.model.maybeFailure, Option.some(offline))

        s.subscription(keys, PresenterPageMessage.PressedNext())
        assert.deepStrictEqual(s.model.maybeFailure, Option.none())
        s.resolve(StepPoll, Component.noop)
      }))
  })

  describe("J, R and F", () => {
    it.effect("J closes the Active Poll, and does nothing on the join screen", () =>
      Effect.gen(function*() {
        const joinScreen = yield* presenting()
        joinScreen.subscription(keys, PresenterPageMessage.PressedClose())
          .expectNone()

        const s = yield* presenting(presenter({ activePoll: results() }))
        s.subscription(keys, PresenterPageMessage.PressedClose())
          .expectExact(ClosePoll)
          .check(issuedWith({ pollId: favouriteId }))
          .fail(ClosePoll, offline)
        assert.deepStrictEqual(s.model.maybeFailure, Option.some(offline))
      }))

    it.effect("R reveals Hidden Results, and only those", () =>
      Effect.gen(function*() {
        const shown = yield* presenting(presenter({ activePoll: results() }))
        shown.subscription(keys, PresenterPageMessage.PressedReveal())
          .expectNone()

        const s = yield* presenting(
          presenter({ activePoll: results({ hidden: true, options: [] }) })
        )
        s.subscription(keys, PresenterPageMessage.PressedReveal())
          .expectExact(RevealResults)
          .check(issuedWith({ pollId: favouriteId }))
          .resolve(RevealResults, {
            ...favourite,
            resultsVisibility: "revealed"
          })
        assert.deepStrictEqual(s.model.maybeFailure, Option.none())
      }))

    it.effect("F enters full screen", () =>
      Effect.gen(function*() {
        const s = yield* presenting()
        s.subscription(keys, PresenterPageMessage.PressedFullScreen())
          .expectExact(EnterFullScreen)
          .resolve(EnterFullScreen, Component.noop)
      }))
  })

  it.effect("hides a Word Cloud entry, showing why it failed", () =>
    Effect.gen(function*() {
      const s = yield* presenting(presenter({ activePoll: wordResults() }))
      s.send(PresenterPageMessage.ClickedHide({ pollId: wordsId, text: "fun" }))
        .expectExact(HideEntry)
        .check(issuedWith({ pollId: wordsId, text: "fun" }))
        .fail(HideEntry, offline)
      assert.deepStrictEqual(s.model.maybeFailure, Option.some(offline))
    }))
})
