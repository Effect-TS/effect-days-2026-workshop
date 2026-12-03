import type { Presentation, PresentationId } from "@workshop/domain"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { Icon } from "./Icon.ts"
import { button } from "./Styles.ts"

export type ShellSection = "presentations" | "participants" | "embedKeys"

/**
 * The Facilitator pages' frame: a sidebar with the app's sections and every
 * Presentation, a top bar with breadcrumbs and the page's actions, and the
 * page itself filling the rest of the window.
 */
export const AppShell = <M, C extends View.Children<M>, A extends View.Children<M> = []>(
  h: Html.H<M>,
  options: {
    readonly section: ShellSection
    /** `null` while loading or when the list couldn't be fetched. */
    readonly presentations: ReadonlyArray<Presentation> | null
    readonly currentPresentationId: PresentationId | null
    /** The current page last, e.g. `["Presentations", "Workshop"]`. */
    readonly crumbs: ReadonlyArray<string>
    readonly onToggleTheme: M
    /** Without it, the sidebar's "New Presentation" button goes to the Dashboard with its dialog open. */
    readonly onNewPresentation?: M | undefined
    readonly actions?: A
    readonly children: C
  }
) => {
  const navLink = (href: string, icon: "presentation" | "users" | "key", text: string, active: boolean) =>
    h.a
      .attr("href", href)
      .attr("aria-current", active ? "page" : undefined)
      .class(
        "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13.5px] font-medium transition-colors",
        active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
      )
      .children(Icon(h, icon), text)

  const presentationLink = (presentation: Presentation) => {
    const current = presentation.id === options.currentPresentationId
    const live = presentation.polls.some((poll) => poll.status === "active")
    return h.a
      .key(String(presentation.id))
      .attr("href", AppRoute.Dashboard.href({ search: { presentation: presentation.id } }))
      .attr("aria-current", current ? "page" : undefined)
      .attr("title", presentation.title)
      .class(
        "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 transition-colors",
        current ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
      )
      .children(
        live
          ? h.span.class("live-dot").attr("title", "A Poll is active")
          : h.span.class("size-[7px] shrink-0 rounded-full bg-border-strong"),
        h.span.class("min-w-0 flex-1 truncate").children(presentation.title),
        h.span.class("font-mono text-[11px] text-subtle-foreground").children(String(presentation.polls.length))
      )
  }

  const newPresentation = options.onNewPresentation === undefined
    ? h.a
      .class(button("ghost", "iconSm"))
      .attr("href", AppRoute.Dashboard.href({ search: { new: true } }))
      .attr("title", "New Presentation")
      .attr("aria-label", "New Presentation")
      .children(Icon(h, "plus").class("size-3.5"))
    : h.button
      .class(button("ghost", "iconSm"))
      .attr("type", "button")
      .attr("title", "New Presentation")
      .attr("aria-label", "New Presentation")
      .on("click", () => options.onNewPresentation)
      .children(Icon(h, "plus").class("size-3.5"))

  const crumbs = options.crumbs.flatMap((crumb, index) => {
    const last = index === options.crumbs.length - 1
    const item = last
      ? h.span.class("truncate font-medium text-foreground").attr("aria-current", "page").children(crumb)
      : index === 0
      ? h.a.class("text-muted-foreground hover:text-foreground").attr("href", AppRoute.Dashboard.href()).children(crumb)
      : h.span.class("text-muted-foreground").children(crumb)
    return index === 0 ? [item] : [Icon(h, "chevronRight").class("size-3.5 text-subtle-foreground"), item]
  })

  return h.div
    .attr("data-app-shell", "")
    .class(
      "grid h-dvh grid-cols-1 bg-background font-sans text-[13px] leading-normal text-foreground antialiased md:grid-cols-[252px_minmax(0,1fr)]"
    )
    .children(
      h.aside
        .class("hidden min-h-0 flex-col border-r border-border md:flex")
        .attr("aria-label", "Sections")
        .children(
          h.div
            .class("flex h-14 shrink-0 items-center gap-2.5 border-b border-border px-[18px]")
            .children(
              h.a.attr("href", AppRoute.Dashboard.href()).class("text-[17px] font-bold tracking-tight").children(
                "polls"
              ),
              h.span
                .class("rounded-sm border border-border-strong px-1.5 font-mono text-[11px] text-subtle-foreground")
                .children("effect days 2026")
            ),
          h.nav
            .class("flex flex-col gap-px px-2.5 pt-3 pb-1")
            .children(
              navLink(AppRoute.Dashboard.href(), "presentation", "Presentations", options.section === "presentations"),
              navLink(AppRoute.Participants.href(), "users", "Participants", options.section === "participants"),
              navLink(AppRoute.EmbedKeys.href(), "key", "Embed Keys", options.section === "embedKeys")
            ),
          h.div
            .class("flex items-center justify-between px-5 pt-[18px] pb-1.5")
            .children(h.span.class("eyebrow").children("presentations"), newPresentation),
          h.nav
            .class("flex min-h-0 flex-1 flex-col gap-px overflow-auto px-2.5 pb-3")
            .attr("aria-label", "Presentations")
            .children(
              options.presentations === null
                ? h.p.class("px-2.5 py-1.5 text-subtle-foreground").children("Loading…")
                : options.presentations.length === 0
                ? h.p.class("px-2.5 py-1.5 text-subtle-foreground").children("None yet.")
                : options.presentations.map(presentationLink)
            ),
          h.div.class("flex items-center justify-between border-t border-border px-4 py-3").children(
            h.span.class("font-mono text-[11px] text-subtle-foreground").children("facilitator"),
            h.button
              .class(button("outline", "icon"))
              .attr("type", "button")
              .attr("title", "Switch light or dark")
              .attr("aria-label", "Switch light or dark")
              .on("click", () => options.onToggleTheme)
              .children(Icon(h, "moon").class("dark:hidden"), Icon(h, "sun").class("hidden dark:block"))
          )
        ),
      h.div.class("flex min-h-0 min-w-0 flex-col").children(
        h.header
          .class("flex h-14 shrink-0 items-center gap-2.5 border-b border-border bg-background/85 px-5 backdrop-blur")
          .children(
            h.nav
              .class("flex min-w-0 flex-1 items-center gap-1.5 whitespace-nowrap")
              .attr("aria-label", "Breadcrumbs")
              .children(...crumbs),
            h.div.class("flex items-center gap-2").children(options.actions ?? [])
          ),
        h.div.class("flex min-h-0 flex-1 flex-col").children(options.children)
      )
    )
}
