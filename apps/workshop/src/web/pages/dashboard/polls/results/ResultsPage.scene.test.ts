import { ActionFailure } from "#domain/Action"
import { ApiUnreachable } from "#domain/LoadErrors"
import { describe, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import {
  ActivatePoll,
  ClosePoll,
  HideEntry,
  RevealResults
} from "../../../../presentations/PollActions.ts"
import { issuedWith } from "../../../../testing/Pending.ts"
import {
  favourite,
  favouriteId,
  results,
  wordResults,
  wordsId
} from "../../../../testing/Samples.ts"
import { ResultsPageNoDeps } from "./ResultsPage.ts"

const button = (name: string) => HtmlLocator.role("button", { name })

describe("ResultsPage", () => {
  it.effect("closes an active Poll, its buttons disabled meanwhile", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ResultsPageNoDeps, {
        pollId: favouriteId
      })
      s.loaded("results", Option.some(results()))
        .expect(HtmlLocator.role("heading", { name: favourite.question }))
        .toExist()
        .expect(button("Activate")).toBeAbsent()
        .expect(button("Reveal results")).toBeAbsent()
        .click(button("Close"))
        .expectExact(ClosePoll)
        .check(issuedWith({ pollId: favouriteId }))
        .expect(button("Close")).toBeDisabled()
        .resolve(ClosePoll, { ...favourite, status: "closed" })
        .expect(button("Close")).toBeDisabled(false)
    }))

  it.effect("activates a closed Poll and shows why that failed", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ResultsPageNoDeps, {
        pollId: favouriteId
      })
      s.loaded("results", Option.some(results({ status: "closed" })))
        .click(button("Activate"))
        .expectExact(ActivatePoll)
        .check(issuedWith({ pollId: favouriteId }))
        .expect(button("Activate")).toBeDisabled()
        .fail(
          ActivatePoll,
          ActionFailure.Refused({ message: "Poll not found" })
        )
        .expect(Locator.text("Poll not found")).toExist()
        .expect(button("Activate")).toBeDisabled(false)
        // The next action clears it.
        .click(button("Activate"))
        .expect(Locator.text("Poll not found")).toBeAbsent()
        .resolve(ActivatePoll, { ...favourite, status: "active" })
    }))

  it.effect("reveals Hidden Results", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ResultsPageNoDeps, {
        pollId: favouriteId
      })
      s.loaded("results", Option.some(results({ hidden: true, options: [] })))
        .click(button("Reveal results"))
        .expectExact(RevealResults)
        .check(issuedWith({ pollId: favouriteId }))
        .expect(button("Reveal results")).toBeDisabled()
        .resolve(RevealResults, { ...favourite, resultsVisibility: "revealed" })
    }))

  it.effect("hides a Word Cloud entry", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ResultsPageNoDeps, { pollId: wordsId })
      s.loaded("results", Option.some(wordResults()))
        .click(button("Hide \"typed\""))
        .expectExact(HideEntry)
        .check(issuedWith({ pollId: wordsId, text: "typed" }))
        .resolve(HideEntry, wordResults())
    }))

  it.effect("says when the Poll doesn't exist, or why its results didn't load", () =>
    Effect.gen(function*() {
      const missing = yield* HtmlScene.make(ResultsPageNoDeps, {
        pollId: favouriteId
      })
      missing.loaded("results", Option.none())
        .expect(Locator.text("That Poll doesn't exist.")).toExist()

      const unreachable = new ApiUnreachable({
        resource: "this Poll's results",
        timedOut: true
      })
      const failed = yield* HtmlScene.make(ResultsPageNoDeps, {
        pollId: favouriteId
      })
      failed.expect(Locator.text("Loading...")).toExist()
        .loadFailed("results", unreachable)
        .expect(HtmlLocator.role("alert")).toHaveText(unreachable.message)
    }))
})
