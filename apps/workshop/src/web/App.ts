import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Component, Head, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ParticipantPage } from "./pages/join/ParticipantPage.ts"
import { AppRoute } from "./routes.ts"

/** Every page's title, as `index.html` sets it before the app starts. */
const TITLE = "Effect Days 2026 Workshop"

// The Facilitator pages load from their own chunks, so a Participant joining
// on a phone downloads only the Participant page. Nothing else imports them.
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

const EmbedKeysPage = Component.lazy(
  "EmbedKeysPage",
  () =>
    import("./pages/dashboard/embed-keys/EmbedKeysPage.ts").then((module) =>
      module.EmbedKeysPage
    )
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

/** What a lazy page shows while its chunk loads, or if it can't. */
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

/**
 * The root: holds the current route, follows the Router, and shows the page
 * for it. Each page provides its own Layers, so there is no `AppNoDeps`.
 */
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
  // Each page is keyed by its path, so another path mounts a fresh page and a
  // search change updates it in place. The Dashboard starts over for another
  // Presentation, as each Presentation's link once loaded the page afresh.
  view: (h, { route }) =>
    AppRoute.match(route, {
      Join: (route) =>
        ParticipantPage(h, {
          key: AppRoute.printPath(route),
          props: { route }
        }),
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
      EmbedKeys: (route) =>
        EmbedKeysPage(h, {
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
