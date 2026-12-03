import { type Poll, presentPath, type Presentation } from "@workshop/domain"
import { Option } from "effect"
import { appShell } from "../ui/AppShell.ts"
import { icon } from "../ui/Icon.ts"
import { failureMessage, latestValue, matchLoadable, refreshFailure, staleBanner } from "../ui/Loadable.ts"
import { button } from "../ui/Styles.ts"
import { DashboardPageDef, Message, type Model } from "./definition.ts"
import { currentPresentation, selectedPoll, withPresenter } from "./derived.ts"
import { dashboardDialog } from "./Dialogs.ts"
import { overview } from "./Overview.ts"
import { pollInspector } from "./PollInspector.ts"
import { pollTable } from "./PollTable.ts"

export const view = DashboardPageDef.view((h, stored) => {
  const maybePresentations = latestValue(h.queries.presentations)
  const maybePresentation = Option.flatMap(maybePresentations, (presentations) =>
    currentPresentation(presentations, h.props.maybePresentationId)
  )
  // The newest Presenter snapshot, from the live stream or the refetch after a change, so the
  // Join Code and every Poll's status are current even when the stream missed a snapshot.
  const model = Option.match(maybePresentation, {
    onNone: () => stored,
    onSome: (presentation) => withPresenter(stored, { presentation, queries: h.queries })
  })
  const maybePoll = Option.flatMap(maybePresentation, (presentation) => selectedPoll(presentation, model))

  // A failed refetch of the Presenter snapshot shows too: the Join Code may be out of date.
  const maybeRefreshFailure = Option.orElse(refreshFailure(h.queries.presentations), () =>
    Option.flatMap(maybePresentation, () => failureMessage(h.queries.presenter))
  )

  const main = matchLoadable(h.queries.presentations, {
    onLoading: () => h.p.class("p-7 text-subtle-foreground").children("Loading…"),
    onFailure: (message) => h.p.class("p-7 text-destructive").attr("role", "alert").children(message),
    onValue: () =>
      Option.match(maybePresentation, {
        onNone: () => noPresentations(h),
        onSome: (presentation) => presentationWorkspace(h, { presentation, model, maybePoll })
      })
  })

  return h.div.children(
    appShell(h, {
      section: "presentations",
      maybePresentations,
      maybeCurrentPresentationId: Option.map(maybePresentation, (presentation) => presentation.id),
      crumbs: Option.match(maybePresentation, {
        onNone: () => ["Presentations"],
        onSome: (presentation) => ["Presentations", presentation.title]
      }),
      onToggleTheme: Message.ClickedToggleTheme(),
      onNewPresentation: Message.ClickedNewPresentation(),
      actions: Option.toArray(Option.map(maybePresentation, (presentation) => presentButton(h, presentation))),
      children: [
        Option.match(maybeRefreshFailure, { onNone: () => null, onSome: (message) => staleBanner(h, message) }),
        main
      ]
    }),
    Option.match(model.maybeDialog, {
      onNone: () => null,
      onSome: (dialog) => dashboardDialog(h, { dialog, busy: model.busy })
    })
  )
})

/** The showing Presentation's overview and Polls, beside the selected Poll's inspector. */
const presentationWorkspace = DashboardPageDef.fragment(
  (
    h,
    {
      presentation,
      model,
      maybePoll
    }: { readonly presentation: Presentation; readonly model: Model; readonly maybePoll: Option.Option<Poll> }
  ) =>
    h.div.class("min-h-0 flex-1 overflow-auto xl:grid xl:grid-cols-[minmax(0,1fr)_380px] xl:overflow-hidden").children(
      h.main
        .class("hero-glow min-w-0 px-7 pt-6 pb-10 xl:overflow-auto")
        .children(
          overview(h, { presentation, model }),
          pollTable(h, { presentation, model, maybeSelected: maybePoll })
        ),
      Option.match(maybePoll, {
        onNone: () => null,
        onSome: (poll) => pollInspector(h, { presentation, poll, model })
      })
    )
)

const noPresentations = DashboardPageDef.fragment((h) =>
  h.main.class("hero-glow flex flex-1 items-center justify-center p-7").children(
    h.div.class("flex max-w-sm flex-col items-center gap-3 text-center").children(
      h.p.class("eyebrow").children("getting started"),
      h.h1.class("text-xl font-semibold tracking-tight").children("No Presentations yet"),
      h.p
        .class("text-muted-foreground")
        .children("A Presentation holds the Polls you run during one talk or workshop."),
      h.button
        .class(button("primary"), "mt-2")
        .attr("type", "button")
        .on("click", () => Message.ClickedNewPresentation())
        .children(icon(h, "plus").class("size-3.5"), "New Presentation")
    )
  )
)

const presentButton = DashboardPageDef.fragment((h, presentation: Presentation) =>
  h.a
    .class(button("primary"))
    .attr("href", presentPath(presentation.id))
    .children(icon(h, "play").class("size-3.5 fill-current stroke-0"), "Present")
)
