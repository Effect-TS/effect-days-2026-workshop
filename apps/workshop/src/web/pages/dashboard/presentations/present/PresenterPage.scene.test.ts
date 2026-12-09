import { HideEntry } from "#commands"
import { ActionFailure, ApiUnreachable } from "#domain"
import { afterAll, beforeAll, describe, it, vi } from "@effect/vitest"
import type { PresenterSnapshot } from "@workshop/domain"
import { Effect, Option } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { issuedWith } from "../../../../testing/Pending.ts"
import {
  favourite,
  presentation,
  presentationId,
  presenter,
  results,
  runningTimer,
  wordResults,
  wordsId
} from "../../../../testing/Samples.ts"
import { PresenterPageNoDeps } from "./PresenterPage.ts"

beforeAll(() => {
  vi.stubGlobal("location", { origin: "https://workshop.example" })
})
afterAll(() => {
  vi.unstubAllGlobals()
})

const presenting = Effect.fnUntraced(
  function*(snapshot: PresenterSnapshot = presenter()) {
    const scene = yield* HtmlScene.make(PresenterPageNoDeps, { presentationId })

    return scene.loaded("presentations", [presentation]).loaded(
      "presenter",
      Option.some(snapshot)
    )
  }
)

describe("PresenterPage", () => {
  it.effect("starts on the join screen, with the join URL and its QR code", () =>
    Effect.gen(function*() {
      const scene = yield* presenting()
      const url = "https://workshop.example/join?code=effect-days"
      scene.expect(HtmlLocator.role("heading", { name: "Scan to join" }))
        .toExist()
        .expect(Locator.text("workshop.example/join?code=effect-days"))
        .toExist()
        .expect(Locator.text("effect-days")).toExist()
        .expect(HtmlLocator.role("img", { name: `QR code for ${url}` }))
        .toExist()
        .expect(
          Locator.text(
            "← → Poll · J join screen · R reveal results · F full screen · T theme"
          )
        ).toExist()
    }))

  it.effect("counts down a Timed Poll for the room", () =>
    Effect.gen(function*() {
      const scene = yield* presenting(
        presenter({ activePoll: results({ timer: runningTimer }) })
      )
      scene.expect(HtmlLocator.role("timer")).toHaveText("1:00")
    }))

  it.effect("shows the Active Poll's question and live results", () =>
    Effect.gen(function*() {
      const scene = yield* presenting(presenter({ activePoll: results() }))
      scene.expect(HtmlLocator.role("heading", { name: favourite.question }))
        .toExist()
        .expect(HtmlLocator.role("heading", { name: "Scan to join" }))
        .toBeAbsent()
    }))

  it.effect("hides a Word Cloud entry when its × is clicked, and shows why that failed", () =>
    Effect.gen(function*() {
      const scene = yield* presenting(presenter({ activePoll: wordResults() }))
      scene.click(HtmlLocator.role("button", { name: "Hide \"fun\"" }))
        .expectExact(HideEntry)
        .check(issuedWith({ pollId: wordsId, text: "fun" }))
        .fail(HideEntry, ActionFailure.Refused({ message: "Poll not found" }))
        .expect(Locator.text("Poll not found")).toExist()
    }))

  it.effect("says when the Presentation doesn't exist", () =>
    Effect.gen(function*() {
      const scene = yield* HtmlScene.make(PresenterPageNoDeps, {
        presentationId
      })
      scene.loaded("presentations", [])
        .loaded("presenter", Option.none())
        .expect(Locator.text("That Presentation doesn't exist.")).toExist()
    }))

  it.effect("keeps the last snapshot through a failed refetch, and says so", () =>
    Effect.gen(function*() {
      const unreachable = new ApiUnreachable({
        resource: "this Presentation's Join Code and Active Poll",
        timedOut: false
      })
      const scene = yield* presenting()
      scene.loadFailed("presenter", unreachable)
        .expect(HtmlLocator.role("heading", { name: "Scan to join" })).toExist()
        .expect(HtmlLocator.role("status")).toHaveText(
          `${unreachable.message} Showing what last loaded.`
        )
    }))
})
