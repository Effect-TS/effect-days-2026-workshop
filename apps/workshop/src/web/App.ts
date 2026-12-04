import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Component, Head, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ParticipantPage } from "./pages/join/ParticipantPage.ts"
import { AppRoute } from "./routes.ts"

// Must match the <title> in index.html.
const TITLE = "Effect Days 2026 Workshop"

const PARTICIPANT_KEY = "participant"

// Nothing else may import the Facilitator pages, so a Participant's phone
// downloads only the Participant page.
const DashboardPage = Component.lazy(
  "DashboardPage",
  () =>
    import("./pages/dashboard/DashboardPage.ts").then((module) =>
      module.DashboardPage
    )
)

const ParticipantsPage = Component.lazy(
  "ParticipantsPage",
  () =>
    import("./pages/dashboard/participants/ParticipantsPage.ts").then((
      module
    ) => module.ParticipantsPage)
)

const PresenterTokensPage = Component.lazy(
  "PresenterTokensPage",
  () =>
    import("./pages/dashboard/presenter-tokens/PresenterTokensPage.ts").then((
      module
    ) => module.PresenterTokensPage)
)

const ResultsPage = Component.lazy(
  "ResultsPage",
  () =>
    import("./pages/dashboard/polls/results/ResultsPage.ts").then((module) =>
      module.ResultsPage
    )
)

const PresenterPage = Component.lazy(
  "PresenterPage",
  () =>
    import("./pages/dashboard/presentations/present/PresenterPage.ts").then((
      module
    ) => module.PresenterPage)
)

export const AppProps = Schema.Struct({ route: AppRoute })

export const AppModel = Schema.Struct({ route: AppRoute })

export const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute }
})
export type AppMessage = typeof AppMessage.Type

const AppDef = Html.component({
  name: "App",
  props: AppProps,
  model: AppModel,
  message: AppMessage
})

const pageFallback = AppDef.fragment((
  h,
  result: AsyncResult.AsyncResult<unknown, unknown>
) =>
  h.p
    .class("p-7 text-subtle-foreground")
    .children(
      AsyncResult.isFailure(result)
        ? "Couldn't load this page. Reload to try again."
        : "Loading…"
    )
)

export const App = AppDef.make({
  init: ($) => ({ route: $.props.route }),
  update: {
    ChangedRoute: ($, { route }) => $.evolve({ route })
  },
  subscriptions: ({ model }) => [
    Router.subscription(
      AppRoute,
      model.route,
      (route) => AppMessage.ChangedRoute({ route })
    )
  ],
  head: () => [Head.title(TITLE)],
  view: (h, { route }) =>
    AppRoute.match(route, {
      // One key for both, so moving from /join to /poll keeps the page.
      Join: (route) =>
        ParticipantPage(h, { key: PARTICIPANT_KEY, props: { route } }),
      Poll: (route) =>
        ParticipantPage(h, { key: PARTICIPANT_KEY, props: { route } }),
      Dashboard: (route) =>
        DashboardPage(h, {
          key: `${AppRoute.printPath(route)}?presentation=${
            route.search.presentation ?? ""
          }`,
          props: { route },
          fallback: (result) => pageFallback(h, result)
        }),
      Participants: (route) =>
        ParticipantsPage(h, {
          key: AppRoute.printPath(route),
          fallback: (result) => pageFallback(h, result)
        }),
      PresenterTokens: (route) =>
        PresenterTokensPage(h, {
          key: AppRoute.printPath(route),
          fallback: (result) => pageFallback(h, result)
        }),
      Results: (route) =>
        ResultsPage(h, {
          key: AppRoute.printPath(route),
          props: { pollId: route.params.pollId },
          fallback: (result) => pageFallback(h, result)
        }),
      Present: (route) =>
        PresenterPage(h, {
          key: AppRoute.printPath(route),
          props: { presentationId: route.params.presentationId },
          fallback: (result) => pageFallback(h, result)
        })
    })
})
