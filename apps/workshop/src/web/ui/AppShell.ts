import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import {
  DASHBOARD_PATH,
  EMBED_KEYS_PATH,
  NEW_PRESENTATION_PATH,
  PARTICIPANTS_PATH,
  presentationPath,
  type Presentation,
  type PresentationId
} from "@workshop/domain"
import { Array, Option } from "effect"
import { icon, type IconName } from "./Icon.ts"
import { button } from "./Styles.ts"

export type ShellSection = "presentations" | "participants" | "embedKeys"

/** What the sidebar shows: the app's sections and every Presentation. */
interface SidebarOptions<M> {
  readonly section: ShellSection
  /** None while loading or when the list couldn't be fetched. */
  readonly maybePresentations: Option.Option<ReadonlyArray<Presentation>>
  readonly maybeCurrentPresentationId: Option.Option<PresentationId>
  readonly onToggleTheme: M
  /** Without it, the sidebar's "New Presentation" button goes to the Dashboard with its dialog open. */
  readonly onNewPresentation?: M | undefined
}

/**
 * The Facilitator pages' frame: a sidebar with the app's sections and every
 * Presentation, a top bar with breadcrumbs and the page's actions, and the
 * page itself filling the rest of the window.
 */
export const appShell = <M, C extends View.Children<M>, A extends View.Children<M> = []>(
  h: Html.H<M>,
  options: SidebarOptions<M> & {
    /** The current page last, e.g. `["Presentations", "Workshop"]`. */
    readonly crumbs: ReadonlyArray<string>
    readonly actions?: A
    readonly children: C
  }
) =>
  h.div
    .attr("data-app-shell", "")
    .class(
      "grid h-dvh grid-cols-1 bg-background font-sans text-[13px] leading-normal text-foreground antialiased md:grid-cols-[252px_minmax(0,1fr)]"
    )
    .children(
      sidebar(h, options),
      h.div
        .class("flex min-h-0 min-w-0 flex-col")
        .children(
          topBar(h, { crumbs: options.crumbs, actions: options.actions ?? [] }),
          h.div.class("flex min-h-0 flex-1 flex-col").children(options.children)
        )
    )

// -----------------------------------------------------------------------------
// Sidebar
// -----------------------------------------------------------------------------

const sidebar = <M>(h: Html.H<M>, options: SidebarOptions<M>) =>
  h.aside
    .class("hidden min-h-0 flex-col border-r border-border md:flex")
    .attr("aria-label", "Sections")
    .children(
      brand(h),
      sectionNav(h, options.section),
      h.div
        .class("flex items-center justify-between px-5 pt-[18px] pb-1.5")
        .children(
          h.span.class("eyebrow").children("presentations"),
          newPresentationButton(h, options.onNewPresentation)
        ),
      presentationList(h, options),
      sidebarFooter(h, options.onToggleTheme)
    )

const brand = <M>(h: Html.H<M>) =>
  h.div
    .class("flex h-14 shrink-0 items-center gap-2.5 border-b border-border px-[18px]")
    .children(
      h.a.attr("href", DASHBOARD_PATH).class("text-[17px] font-bold tracking-tight").children("polls"),
      h.span
        .class("rounded-sm border border-border-strong px-1.5 font-mono text-[11px] text-subtle-foreground")
        .children("effect days 2026")
    )

const sectionNav = <M>(h: Html.H<M>, section: ShellSection) =>
  h.nav.class("flex flex-col gap-px px-2.5 pt-3 pb-1").children(
    navLink(h, {
      href: DASHBOARD_PATH,
      iconName: "presentation",
      text: "Presentations",
      active: section === "presentations"
    }),
    navLink(h, {
      href: PARTICIPANTS_PATH,
      iconName: "users",
      text: "Participants",
      active: section === "participants"
    }),
    navLink(h, { href: EMBED_KEYS_PATH, iconName: "key", text: "Embed Keys", active: section === "embedKeys" })
  )

const navLink = <M>(
  h: Html.H<M>,
  {
    href,
    iconName,
    text,
    active
  }: { readonly href: string; readonly iconName: IconName; readonly text: string; readonly active: boolean }
) =>
  h.a
    .attr("href", href)
    .attr("aria-current", active ? "page" : undefined)
    .class(
      "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13.5px] font-medium transition-colors",
      active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
    )
    .children(icon(h, iconName), text)

const newPresentationButton = <M>(h: Html.H<M>, onNewPresentation: M | undefined) =>
  onNewPresentation === undefined
    ? h.a
        .class(button("ghost", "iconSm"))
        .attr("href", NEW_PRESENTATION_PATH)
        .attr("title", "New Presentation")
        .attr("aria-label", "New Presentation")
        .children(icon(h, "plus").class("size-3.5"))
    : h.button
        .class(button("ghost", "iconSm"))
        .attr("type", "button")
        .attr("title", "New Presentation")
        .attr("aria-label", "New Presentation")
        .on("click", () => onNewPresentation)
        .children(icon(h, "plus").class("size-3.5"))

const presentationList = <M>(h: Html.H<M>, options: SidebarOptions<M>) =>
  h.nav
    .class("flex min-h-0 flex-1 flex-col gap-px overflow-auto px-2.5 pb-3")
    .attr("aria-label", "Presentations")
    .children(
      Option.match(options.maybePresentations, {
        onNone: () => h.p.class("px-2.5 py-1.5 text-subtle-foreground").children("Loading…"),
        onSome: (presentations) =>
          Array.match(presentations, {
            onEmpty: () => h.p.class("px-2.5 py-1.5 text-subtle-foreground").children("None yet."),
            onNonEmpty: (listed) =>
              Array.map(listed, (presentation) =>
                presentationLink(h, presentation, {
                  current: Option.contains(options.maybeCurrentPresentationId, presentation.id)
                })
              )
          })
      })
    )

const presentationLink = <M>(h: Html.H<M>, presentation: Presentation, { current }: { readonly current: boolean }) =>
  h.a
    .key(String(presentation.id))
    .attr("href", presentationPath(presentation.id))
    .attr("aria-current", current ? "page" : undefined)
    .attr("title", presentation.title)
    .class(
      "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 transition-colors",
      current ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
    )
    .children(
      Array.some(presentation.polls, (poll) => poll.status === "active")
        ? h.span.class("live-dot").attr("title", "A Poll is active")
        : h.span.class("size-[7px] shrink-0 rounded-full bg-border-strong"),
      h.span.class("min-w-0 flex-1 truncate").children(presentation.title),
      h.span.class("font-mono text-[11px] text-subtle-foreground").children(String(presentation.polls.length))
    )

const sidebarFooter = <M>(h: Html.H<M>, onToggleTheme: M) =>
  h.div.class("flex items-center justify-between border-t border-border px-4 py-3").children(
    h.span.class("font-mono text-[11px] text-subtle-foreground").children("facilitator"),
    h.button
      .class(button("outline", "icon"))
      .attr("type", "button")
      .attr("title", "Switch light or dark")
      .attr("aria-label", "Switch light or dark")
      .on("click", () => onToggleTheme)
      .children(icon(h, "moon").class("dark:hidden"), icon(h, "sun").class("hidden dark:block"))
  )

// -----------------------------------------------------------------------------
// Top bar
// -----------------------------------------------------------------------------

const topBar = <M, A extends View.Children<M>>(
  h: Html.H<M>,
  { crumbs, actions }: { readonly crumbs: ReadonlyArray<string>; readonly actions: A }
) =>
  h.header
    .class("flex h-14 shrink-0 items-center gap-2.5 border-b border-border bg-background/85 px-5 backdrop-blur")
    .children(
      h.nav
        .class("flex min-w-0 flex-1 items-center gap-1.5 whitespace-nowrap")
        .attr("aria-label", "Breadcrumbs")
        .children(...breadcrumbs(h, crumbs)),
      h.div.class("flex items-center gap-2").children(actions)
    )

/** Each crumb, with a chevron before every one but the first. */
const breadcrumbs = <M>(h: Html.H<M>, crumbs: ReadonlyArray<string>) =>
  Array.flatMap(crumbs, (crumb, index) => {
    const item = crumbItem(h, crumb, { first: index === 0, last: index === crumbs.length - 1 })
    return index === 0 ? [item] : [icon(h, "chevronRight").class("size-3.5 text-subtle-foreground"), item]
  })

/** The current page (last), a link back to the Dashboard (first), or a plain label. */
const crumbItem = <M>(
  h: Html.H<M>,
  crumb: string,
  { first, last }: { readonly first: boolean; readonly last: boolean }
) => {
  if (last) {
    return h.span.class("truncate font-medium text-foreground").attr("aria-current", "page").children(crumb)
  } else if (first) {
    return h.a.class("text-muted-foreground hover:text-foreground").attr("href", DASHBOARD_PATH).children(crumb)
  } else {
    return h.span.class("text-muted-foreground").children(crumb)
  }
}
