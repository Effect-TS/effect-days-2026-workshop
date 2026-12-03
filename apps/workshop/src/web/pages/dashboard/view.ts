import {
  actionButton,
  appShell,
  button,
  failureMessage,
  icon,
  matchLoadable,
  refreshFailure,
  staleBanner
} from "#components"
import { type LiveSnapshots, selectedPoll } from "#domain"
import { AppRoute } from "#routes"
import type { Presentation } from "@workshop/domain"
import { Array, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { actions } from "./commands.ts"
import {
  DashboardPageDef,
  DashboardPageMessage,
  type DashboardPageModel,
  latestSnapshot,
  showing
} from "./definition.ts"
import { dialogView } from "./dialogs.ts"
import { overview } from "./overview.ts"
import { pollInspector } from "./pollInspector.ts"
import { pollTable } from "./pollTable.ts"

const emptyState = DashboardPageDef.fragment((h) =>
  h.main.class("hero-glow flex flex-1 items-center justify-center p-7")
    .children(
      h.div.class("flex max-w-sm flex-col items-center gap-3 text-center")
        .children(
          h.p.class("eyebrow").children("getting started"),
          h.h1.class("text-xl font-semibold tracking-tight").children(
            "No Presentations yet"
          ),
          h.p
            .class("text-muted-foreground")
            .children(
              "A Presentation holds the Polls you run during one talk or workshop."
            ),
          actionButton(h, {
            variant: "primary",
            onPress: DashboardPageMessage.ClickedNewPresentation()
          })
            .class("mt-2")
            .children(icon(h, "plus").class("size-3.5"), "New Presentation")
        )
    )
)

/** The Presentation's numbers and Polls, and the selected Poll beside them. */
const presentationView = DashboardPageDef.fragment((
  h,
  { busy, live, model, presentation }: {
    readonly presentation: Presentation
    readonly model: DashboardPageModel
    readonly live: LiveSnapshots
    readonly busy: boolean
  }
) => {
  const maybePoll = selectedPoll(presentation, {
    maybeSelectedPollId: model.maybeSelectedPollId,
    maybePresenter: live.maybePresenter
  })

  return h.div
    .class(
      "min-h-0 flex-1 overflow-auto xl:grid xl:grid-cols-[minmax(0,1fr)_380px] xl:overflow-hidden"
    )
    .children(
      h.main
        .class("hero-glow min-w-0 px-7 pt-6 pb-10 xl:overflow-auto")
        .children(
          overview(h, { presentation, live, model, busy }),
          pollTable(h, {
            presentation,
            live,
            filter: model.filter,
            maybeSelectedPollId: Option.map(maybePoll, (poll) => poll.id),
            busy
          })
        ),
      Option.isSome(maybePoll) &&
        pollInspector(h, { presentation, poll: maybePoll.value, live, busy })
    )
})

/** The header's link to present the Presentation showing. */
const presentLink = DashboardPageDef.fragment((
  h,
  presentation: Presentation
) =>
  h.a
    .class(button("primary"))
    .attr(
      "href",
      AppRoute.Present.href({ params: { presentationId: presentation.id } })
    )
    .children(
      icon(h, "play").class("size-3.5 fill-current stroke-0"),
      "Present"
    )
)

export const view = DashboardPageDef.view((h, model) => {
  const maybePresentations = AsyncResult.value(h.queries.presentations)
  const maybePresentation = showing(h.queries.presentations, h.props.route)
  const live: LiveSnapshots = {
    maybePresenter: latestSnapshot(h.queries.presenter),
    maybeInspected: latestSnapshot(h.queries.inspected)
  }
  const busy = Array.some(actions, (action) => h.isRunning(action))

  // A failed refetch of the Presenter snapshot shows too: the Join Code may be out of date.
  const maybeRefreshFailure = Option.orElse(
    refreshFailure(h.queries.presentations),
    () =>
      Option.flatMap(
        maybePresentation,
        () => failureMessage(h.queries.presenter)
      )
  )

  const main = matchLoadable(h.queries.presentations, {
    onLoading: () =>
      h.p.class("p-7 text-subtle-foreground").children("Loading…"),
    onFailure: (message) =>
      h.p.class("p-7 text-destructive").attr("role", "alert").children(message),
    onValue: () =>
      Option.match(maybePresentation, {
        onNone: () => emptyState(h),
        onSome: (presentation) =>
          presentationView(h, { presentation, model, live, busy })
      })
  })

  return h.div.children(
    appShell(h, {
      section: "presentations",
      maybePresentations,
      maybeCurrentPresentationId: Option.map(
        maybePresentation,
        (presentation) => presentation.id
      ),
      crumbs: Option.match(maybePresentation, {
        onNone: () => ["Presentations"],
        onSome: (presentation) => ["Presentations", presentation.title]
      }),
      onToggleTheme: DashboardPageMessage.ClickedToggleTheme(),
      onNewPresentation: DashboardPageMessage.ClickedNewPresentation(),
      actions: Option.match(maybePresentation, {
        onNone: () => [],
        onSome: (presentation) => [presentLink(h, presentation)]
      }),
      children: [staleBanner(h, maybeRefreshFailure), main]
    }),
    Option.isSome(model.maybeDialog) &&
      dialogView(h, { dialog: model.maybeDialog.value, busy })
  )
})
