import { AppRoute } from "#routes"
import type { Presentation, PresentationId } from "@workshop/domain"
import { Array, Option } from "effect"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { actionButton } from "./actionButton.ts"
import { icon } from "./icon.ts"
import { button } from "./styles.ts"

export type ShellSection = "presentations" | "participants" | "embedKeys"

/**
 * The Facilitator pages' frame: a sidebar with the app's sections and every
 * Presentation, a top bar with breadcrumbs and the page's actions, and the
 * page itself filling the rest of the window.
 */
export const appShell = <
  M,
  C extends View.Children<M>,
  A extends View.Children<M> = []
>(
  h: Html.H<M>,
  options: {
    readonly section: ShellSection
    /** None while loading or when the list couldn't be fetched. */
    readonly maybePresentations: Option.Option<ReadonlyArray<Presentation>>
    readonly maybeCurrentPresentationId: Option.Option<PresentationId>
    /** The current page last, e.g. `["Presentations", "Workshop"]`. */
    readonly crumbs: ReadonlyArray<string>
    readonly onToggleTheme: M
    /** Without it, the sidebar's "New Presentation" button goes to the Dashboard with its dialog open. */
    readonly onNewPresentation?: M | undefined
    readonly actions?: A
    readonly children: C
  }
) => {
  const navLink = ({ active, href, iconName, text }: {
    readonly href: string
    readonly iconName: "presentation" | "users" | "key"
    readonly text: string
    readonly active: boolean
  }) =>
    h.a
      .attr("href", href)
      .attr("aria-current", active ? "page" : undefined)
      .class(
        "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13.5px] font-medium transition-colors",
        active
          ? "bg-muted text-foreground"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      )
      .children(icon(h, iconName), text)

  const presentationLink = (presentation: Presentation) => {
    const current = Option.contains(
      options.maybeCurrentPresentationId,
      presentation.id
    )
    const live = Array.some(
      presentation.polls,
      (poll) => poll.status === "active"
    )
    return h.a
      .key(String(presentation.id))
      .attr(
        "href",
        AppRoute.Dashboard.href({ search: { presentation: presentation.id } })
      )
      .attr("aria-current", current ? "page" : undefined)
      .attr("title", presentation.title)
      .class(
        "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 transition-colors",
        current
          ? "bg-muted text-foreground"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      )
      .children(
        live
          ? h.span.class("live-dot").attr("title", "A Poll is active")
          : h.span.class("size-[7px] shrink-0 rounded-full bg-border-strong"),
        h.span.class("min-w-0 flex-1 truncate").children(presentation.title),
        h.span.class("font-mono text-[11px] text-subtle-foreground").children(
          String(presentation.polls.length)
        )
      )
  }

  const newPresentation = options.onNewPresentation === undefined
    ? h.a
      .class(button("ghost", "iconSm"))
      .attr("href", AppRoute.Dashboard.href({ search: { new: true } }))
      .attr("title", "New Presentation")
      .attr("aria-label", "New Presentation")
      .children(icon(h, "plus").class("size-3.5"))
    : actionButton(h, {
      variant: "ghost",
      size: "iconSm",
      onPress: options.onNewPresentation
    })
      .attr("title", "New Presentation")
      .attr("aria-label", "New Presentation")
      .children(icon(h, "plus").class("size-3.5"))

  const crumb = (text: string, index: number) => {
    if (index === options.crumbs.length - 1) {
      return h.span.class("truncate font-medium text-foreground").attr(
        "aria-current",
        "page"
      ).children(text)
    } else if (index === 0) {
      return h.a.class("text-muted-foreground hover:text-foreground").attr(
        "href",
        AppRoute.Dashboard.href()
      ).children(
        text
      )
    } else {
      return h.span.class("text-muted-foreground").children(text)
    }
  }

  const crumbs = Array.flatMap(options.crumbs, (text, index) =>
    index === 0
      ? [crumb(text, index)]
      : [
        icon(h, "chevronRight").class("size-3.5 text-subtle-foreground"),
        crumb(text, index)
      ])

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
            .class(
              "flex h-14 shrink-0 items-center gap-2.5 border-b border-border px-[18px]"
            )
            .children(
              h.a.attr("href", AppRoute.Dashboard.href()).class(
                "text-[17px] font-bold tracking-tight"
              ).children(
                "polls"
              ),
              h.span
                .class(
                  "rounded-sm border border-border-strong px-1.5 font-mono text-[11px] text-subtle-foreground"
                )
                .children("effect days 2026")
            ),
          h.nav
            .class("flex flex-col gap-px px-2.5 pt-3 pb-1")
            .children(
              navLink({
                href: AppRoute.Dashboard.href(),
                iconName: "presentation",
                text: "Presentations",
                active: options.section === "presentations"
              }),
              navLink({
                href: AppRoute.Participants.href(),
                iconName: "users",
                text: "Participants",
                active: options.section === "participants"
              }),
              navLink({
                href: AppRoute.EmbedKeys.href(),
                iconName: "key",
                text: "Embed Keys",
                active: options.section === "embedKeys"
              })
            ),
          h.div
            .class("flex items-center justify-between px-5 pt-[18px] pb-1.5")
            .children(
              h.span.class("eyebrow").children("presentations"),
              newPresentation
            ),
          h.nav
            .class(
              "flex min-h-0 flex-1 flex-col gap-px overflow-auto px-2.5 pb-3"
            )
            .attr("aria-label", "Presentations")
            .children(
              Option.match(options.maybePresentations, {
                onNone: () =>
                  h.p.class("px-2.5 py-1.5 text-subtle-foreground").children(
                    "Loading…"
                  ),
                onSome: Array.match({
                  onEmpty: () =>
                    h.p.class("px-2.5 py-1.5 text-subtle-foreground").children(
                      "None yet."
                    ),
                  onNonEmpty: Array.map(presentationLink)
                })
              })
            ),
          h.div.class(
            "flex items-center justify-between border-t border-border px-4 py-3"
          ).children(
            h.span.class("font-mono text-[11px] text-subtle-foreground")
              .children("facilitator"),
            actionButton(h, {
              variant: "outline",
              size: "icon",
              onPress: options.onToggleTheme
            })
              .attr("title", "Switch light or dark")
              .attr("aria-label", "Switch light or dark")
              .children(
                icon(h, "moon").class("dark:hidden"),
                icon(h, "sun").class("hidden dark:block")
              )
          )
        ),
      h.div.class("flex min-h-0 min-w-0 flex-col").children(
        h.header
          .class(
            "flex h-14 shrink-0 items-center gap-2.5 border-b border-border bg-background/85 px-5 backdrop-blur"
          )
          .children(
            h.nav
              .class(
                "flex min-w-0 flex-1 items-center gap-1.5 whitespace-nowrap"
              )
              .attr("aria-label", "Breadcrumbs")
              .children(...crumbs),
            h.div.class("flex items-center gap-2").children(
              options.actions ?? []
            )
          ),
        h.div.class("flex min-h-0 flex-1 flex-col").children(options.children)
      )
    )
}
