import { afterAll, assert, beforeAll, describe, it, vi } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { HttpClient } from "effect/http"
import { Router } from "effect/ui"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import {
  type ApiClient,
  makeApp,
  settle,
  TEST_JOIN_CODE
} from "../../test/TestApp.ts"
import { App } from "./App.ts"
import { AppRoute } from "./routes.ts"

// The Presenter's join screen reads `location.origin`.
beforeAll(() => {
  vi.stubGlobal("location", { origin: "http://localhost" })
})
afterAll(() => {
  vi.unstubAllGlobals()
})

const playApp = HtmlPlay.make(App, Router.props(AppRoute))
type AppPlay = Effect.Success<typeof playApp>

const withApp = Effect.fnUntraced(function*<S, E, A, E2, R>(
  url: string,
  seed: (facilitator: ApiClient["facilitator"]) => Effect.Effect<S, E>,
  body: (
    play: AppPlay,
    context: {
      readonly seeded: S
      readonly facilitator: ApiClient["facilitator"]
    }
  ) => Effect.Effect<A, E2, R>
) {
  const app = yield* makeApp
  const { facilitator } = yield* app.makeFacilitatorClient()
  const seeded = yield* seed(facilitator)
  const httpClient = yield* app.makeBrowserHttpClient
  const platform = yield* Layer.build(
    Layer.mergeAll(
      Router.memory({ routes: AppRoute, url }),
      Layer.succeed(HttpClient.HttpClient, httpClient)
    ).pipe(Layer.provideMerge(TestHost.layer()))
  )

  return yield* Effect.gen(function*() {
    const play = yield* playApp

    return yield* body(play, { seeded, facilitator })
  }).pipe(Effect.provide(platform))
})

const seedPoll = Effect.fnUntraced(
  function*(facilitator: ApiClient["facilitator"]) {
    const presentation = yield* facilitator.createPresentation({
      payload: { title: "Effect Days 2026" }
    })
    const poll = yield* facilitator.addMultipleChoicePoll({
      params: { presentationId: presentation.id },
      payload: {
        question: "Do you use Effect at work?",
        options: ["Yes", "No"]
      }
    })

    return { presentation, poll }
  }
)

const nothing = () => Effect.void

const currentUrl = Effect.map(Router.Router, (router) => router.location().url)

const liveUpdate = Effect.andThen(settle, TestHost.settle)

describe("App", () => {
  it.effect("sends any other path to the Dashboard, showing the first Presentation", () =>
    withApp("/", seedPoll, (play) =>
      Effect.gen(function*() {
        assert.strictEqual(yield* currentUrl, "/dashboard")
        yield* play.expect(
          HtmlLocator.role("heading", { name: /Effect Days 2026/ })
        ).toExist()
        yield* play.expect(
          HtmlLocator.role("button", { name: "Do you use Effect at work?" })
        ).toExist()
        assert.strictEqual(play.root.head().title, "Effect Days 2026 Workshop")
      })))

  it.effect("opens the New Presentation dialog once for ?new, and creates the Presentation", () =>
    withApp("/dashboard?new", nothing, (play) =>
      Effect.gen(function*() {
        yield* play.expect(
          HtmlLocator.role("heading", { name: "New Presentation" })
        ).toExist()
        assert.strictEqual(yield* currentUrl, "/dashboard")

        yield* play.type(
          HtmlLocator.role("textbox", { name: "Title" }),
          "Lightning talks"
        )
        yield* play.click(
          HtmlLocator.role("button", { name: "Create Presentation" })
        )
        yield* play.expect(
          HtmlLocator.role("heading", { name: "New Presentation" })
        ).toBeAbsent()
        yield* play.expect(
          HtmlLocator.role("heading", { name: /Lightning talks/ })
        ).toExist()
      })))

  it.effect("joins with ?code, moves to /poll, and follows the Active Poll live", () =>
    withApp(
      `/join?code=${TEST_JOIN_CODE}`,
      seedPoll,
      (play, { facilitator, seeded }) =>
        Effect.gen(function*() {
          yield* play.expect(HtmlLocator.role("heading", { name: "You're in" }))
            .toExist()
          assert.strictEqual(yield* currentUrl, "/poll")

          yield* facilitator.activatePoll({
            params: { pollId: seeded.poll.id }
          })
          yield* liveUpdate
          yield* play.expect(
            HtmlLocator.role("heading", { name: "Do you use Effect at work?" })
          ).toExist()

          yield* play.click(HtmlLocator.role("button", { name: "Yes" }))
          yield* play.expect(
            HtmlLocator.role("button", { name: "Change answer" })
          ).toExist()
          yield* liveUpdate
          yield* play.expect(Locator.text("1 response")).toExist()
        })
    ))

  it.effect("says a link with the wrong Join Code isn't valid", () =>
    withApp(
      "/join?code=nope",
      nothing,
      (play) =>
        play.expect(HtmlLocator.role("heading", { name: "Can't join" }))
          .toExist()
    ))

  it.effect("steps the Presenter View to the first Poll with the right arrow", () =>
    withApp("/", seedPoll, (play, { seeded }) =>
      Effect.gen(function*() {
        const router = yield* Router.Router
        yield* router.navigate(
          AppRoute.Present.href({
            params: { presentationId: seeded.presentation.id }
          })
        )
        yield* play.expect(
          HtmlLocator.role("heading", { name: "Scan to join" })
        ).toExist()

        yield* play.press("ArrowRight")
        yield* liveUpdate
        yield* play.expect(
          HtmlLocator.role("heading", { name: "Do you use Effect at work?" })
        ).toExist()
      })))
})
