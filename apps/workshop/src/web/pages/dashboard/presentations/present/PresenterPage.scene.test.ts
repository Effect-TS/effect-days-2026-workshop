import { ActionFailure } from "#domain/Action"
import { ApiUnreachable } from "#domain/LoadErrors"
import { afterAll, beforeAll, describe, it, vi } from "@effect/vitest"
import type { PresenterSnapshot } from "@workshop/domain"
import { Effect, Option } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { HideEntry } from "../../../../presentations/PollActions.ts"
import { issuedWith } from "../../../../testing/Pending.ts"
import {
  favourite,
  presentation,
  presentationId,
  presenter,
  results,
  wordResults,
  wordsId
} from "../../../../testing/Samples.ts"
import { PresenterPageNoDeps } from "./PresenterPage.ts"

// The join screen shows the page's own origin.
beforeAll(() => {
  vi.stubGlobal("location", { origin: "https://workshop.example" })
})
afterAll(() => {
  vi.unstubAllGlobals()
})

const presenting = Effect.fnUntraced(
  function*(snapshot: PresenterSnapshot = presenter()) {
    const s = yield* HtmlScene.make(PresenterPageNoDeps, { presentationId })

    return s.loaded("presentations", [presentation]).loaded(
      "presenter",
      Option.some(snapshot)
    )
  }
)

describe("PresenterPage", () => {
  it.effect("starts on the join screen, with the join URL and its QR code", () =>
    Effect.gen(function*() {
      const s = yield* presenting()
      const url = "https://workshop.example/join?code=effect-days"
      s.expect(Locator.text("Join on your phone")).toExist()
        .expect(Locator.text(url)).toExist()
        .expect(HtmlLocator.role("img", { name: `QR code for ${url}` }))
        .toExist()
        .expect(
          Locator.text(
            "← → Poll · J join screen · R reveal results · F full screen"
          )
        ).toExist()
    }))

  it.effect("shows the Active Poll's question and live results", () =>
    Effect.gen(function*() {
      const s = yield* presenting(presenter({ activePoll: results() }))
      s.expect(HtmlLocator.role("heading", { name: favourite.question }))
        .toExist()
        .expect(Locator.text("Join on your phone")).toBeAbsent()
    }))

  it.effect("hides a Word Cloud entry when its × is clicked, and shows why that failed", () =>
    Effect.gen(function*() {
      const s = yield* presenting(presenter({ activePoll: wordResults() }))
      s.click(HtmlLocator.role("button", { name: "Hide \"fun\"" }))
        .expectExact(HideEntry)
        .check(issuedWith({ pollId: wordsId, text: "fun" }))
        .fail(HideEntry, ActionFailure.Refused({ message: "Poll not found" }))
        .expect(Locator.text("Poll not found")).toExist()
    }))

  it.effect("says when the Presentation doesn't exist", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(PresenterPageNoDeps, { presentationId })
      s.loaded("presentations", [])
        .loaded("presenter", Option.none())
        .expect(Locator.text("That Presentation doesn't exist.")).toExist()
    }))

  it.effect("keeps the last snapshot through a failed refetch, and says so", () =>
    Effect.gen(function*() {
      const unreachable = new ApiUnreachable({
        resource: "this Presentation's Join Code and Active Poll",
        timedOut: false
      })
      const s = yield* presenting()
      s.loadFailed("presenter", unreachable)
        .expect(Locator.text("Join on your phone")).toExist()
        .expect(HtmlLocator.role("status")).toHaveText(
          `${unreachable.message} Showing what last loaded.`
        )
    }))
})
