import { Schema } from "effect"
import { Head, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { DashboardPage } from "./pages/dashboard/DashboardPage.ts"
import { EmbedKeysPage } from "./pages/dashboard/embed-keys/EmbedKeysPage.ts"
import { ParticipantsPage } from "./pages/dashboard/participants/ParticipantsPage.ts"
import { ResultsPage } from "./pages/dashboard/polls/results/ResultsPage.ts"
import { PresenterPage } from "./pages/dashboard/presentations/present/PresenterPage.ts"
import { ParticipantPage } from "./pages/join/ParticipantPage.ts"
import { AppRoute } from "./routes.ts"

/** Every page's title, as `index.html` sets it before the app starts. */
const TITLE = "Effect Days 2026 Workshop"

/** The document title for a page. */
const pageTitle = (route: AppRoute): string =>
  AppRoute.match(route, {
    Join: () => TITLE,
    Dashboard: () => TITLE,
    Participants: () => TITLE,
    EmbedKeys: () => TITLE,
    Results: () => TITLE,
    Present: () => TITLE
  })

export const AppProps = Schema.Struct({ route: AppRoute })

export const AppModel = Schema.Struct({ route: AppRoute })

export const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute }
})

/**
 * The root: holds the current route, follows the Router, and shows the page
 * for it. Each page provides its own Layers, so there is no `AppNoDeps`.
 */
export const App = Html.component({
  name: "App",
  props: AppProps,
  model: AppModel,
  message: AppMessage
}).make({
  init: ($) => ({ route: $.props.route }),
  update: {
    ChangedRoute: ($, { route }) => $.evolve({ route })
  },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) => AppMessage.ChangedRoute({ route }))
  ],
  head: ({ model }) => [Head.title(pageTitle(model.route))],
  // Each page is keyed by its path, so another path mounts a fresh page and a
  // search change updates it in place. The Dashboard starts over for another
  // Presentation, as each Presentation's link once loaded the page afresh.
  view: (h, { route }) =>
    AppRoute.match(route, {
      Join: (route) => ParticipantPage(h, { key: AppRoute.printPath(route), props: { route } }),
      Dashboard: (route) =>
        DashboardPage(h, {
          key: `${AppRoute.printPath(route)}?presentation=${route.search.presentation ?? ""}`,
          props: { route }
        }),
      Participants: (route) => ParticipantsPage(h, { key: AppRoute.printPath(route) }),
      EmbedKeys: (route) => EmbedKeysPage(h, { key: AppRoute.printPath(route) }),
      Results: (route) => ResultsPage(h, { key: AppRoute.printPath(route), props: { pollId: route.params.pollId } }),
      Present: (route) =>
        PresenterPage(h, {
          key: AppRoute.printPath(route),
          props: { presentationId: route.params.presentationId }
        })
    })
})
