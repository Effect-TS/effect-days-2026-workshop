import { type Poll, presentPath, type PollStatus, type Presentation } from "@workshop/domain"
import { Array, Option } from "effect"
import type { View } from "effect/ui"
import { icon, type IconName } from "../ui/Icon.ts"
import { button, input } from "../ui/Styles.ts"
import { DashboardPageDef, Message, type Model, PendingConfirmation, type Renaming } from "./definition.ts"
import { liveCount, liveStatus } from "./derived.ts"

/** The Presentation's title (renamed in place), its actions and its numbers at a glance. */
export const overview = DashboardPageDef.fragment(
  (h, { presentation, model }: { readonly presentation: Presentation; readonly model: Model }) =>
    h.div
      .class("flex flex-col")
      .children(
        Option.match(model.maybeError, { onNone: () => null, onSome: (error) => errorAlert(h, error) }),
        overviewHeader(h, { presentation, model }),
        h.hr.class("hairline"),
        statsGrid(h, { presentation, model })
      )
)

/** The last action's error, until it's dismissed or the next action starts. */
const errorAlert = DashboardPageDef.fragment((h, error: string) =>
  h.div
    .class("mb-5 flex items-start gap-2.5 rounded-md border border-destructive/35 bg-destructive/10 px-3 py-2.5")
    .attr("role", "alert")
    .children(
      icon(h, "alert").class("mt-0.5 text-destructive"),
      h.p.class("flex-1 text-muted-foreground").children(error),
      h.button
        .class(button("ghost", "iconSm"))
        .attr("type", "button")
        .attr("aria-label", "Dismiss")
        .on("click", () => Message.ClickedDismissError())
        .children(icon(h, "x").class("size-3.5"))
    )
)

/** Whether a Poll is live and how many there are, the title, and the Delete button. */
const overviewHeader = DashboardPageDef.fragment(
  (h, { presentation, model }: { readonly presentation: Presentation; readonly model: Model }) => {
    const pollCount = presentation.polls.length
    const isLive = Array.some(presentation.polls, (poll) => liveStatus(poll, model) === "active")

    return h.div.class("flex flex-wrap items-end gap-4 pb-5").children(
      h.div.class("min-w-0 flex-1").children(
        h.p
          .class("mb-2 flex items-center gap-2.5 font-mono text-xs text-subtle-foreground")
          .children(
            isLive
              ? h.span.class("inline-flex items-center gap-1.5 text-brand").children(h.span.class("live-dot"), "live")
              : h.span.children("// no poll live"),
            h.span.children(`// ${pollCount} ${pollCount === 1 ? "poll" : "polls"}`)
          ),
        Option.match(
          Option.filter(model.maybeRenaming, (renaming) => renaming.presentationId === presentation.id),
          {
            onNone: () => presentationTitle(h, presentation),
            onSome: (renaming) => renameForm(h, { renaming, busy: model.busy })
          }
        )
      ),
      h.div.class("flex items-center gap-2").children(
        h.button
          .class(button("danger"))
          .attr("type", "button")
          .disabled(model.busy)
          .on("click", () =>
            Message.ClickedDestructive({
              pending: PendingConfirmation.DeletePresentation({
                presentationId: presentation.id,
                title: presentation.title
              })
            })
          )
          .children(icon(h, "trash").class("size-3.5"), "Delete")
      )
    )
  }
)

const presentationTitle = DashboardPageDef.fragment((h, presentation: Presentation) =>
  h.h1.class("group flex items-center gap-1.5 text-[26px] leading-tight font-semibold tracking-tight").children(
    h.span.class("min-w-0 truncate").children(presentation.title),
    h.button
      .class(button("ghost", "icon"), "opacity-0 group-hover:opacity-100 focus-visible:opacity-100")
      .attr("type", "button")
      .attr("title", "Rename")
      .attr("aria-label", "Rename Presentation")
      .on("click", () => Message.ClickedRename({ presentationId: presentation.id, title: presentation.title }))
      .children(icon(h, "pencil").class("size-3.5"))
  )
)

const renameForm = DashboardPageDef.fragment(
  (h, { renaming, busy }: { readonly renaming: Renaming; readonly busy: boolean }) =>
    h.form
      .class("flex max-w-xl items-center gap-2")
      .on("submit", () => Message.SubmittedRename())
      .children(
        h.label.class("sr-only").attr("for", "rename-title").children("Title"),
        h.input
          .class(input, "h-9 text-lg font-semibold")
          .attr("id", "rename-title")
          .attr("type", "text")
          .attr("autofocus", "")
          .value(renaming.title)
          .on("input", ({ value }) => Message.ChangedRenameTitle({ value }))
          .on("keydown", ({ key }) => (key === "Escape" ? Message.ClickedCancel() : undefined)),
        h.button.class(button("primary")).attr("type", "submit").disabled(busy).children("Save"),
        h.button
          .class(button("ghost"))
          .attr("type", "button")
          .on("click", () => Message.ClickedCancel())
          .children("Cancel")
      )
)

/** The Presentation's numbers: its Polls, the Active Poll, every Response and the Join Code. */
const statsGrid = DashboardPageDef.fragment(
  (h, { presentation, model }: { readonly presentation: Presentation; readonly model: Model }) => {
    const statuses = Array.map(presentation.polls, (poll) => liveStatus(poll, model))
    const countOf = (status: PollStatus) => Array.countBy(statuses, (each) => each === status)
    const maybeActive = Array.findFirstWithIndex(presentation.polls, (poll) => liveStatus(poll, model) === "active")
    const totalResponses = Array.reduce(presentation.polls, 0, (sum, poll) => sum + liveCount(poll, model))

    return h.div.class("mt-5 mb-7 grid grid-cols-2 rounded-lg border border-border bg-card/40 sm:grid-cols-4").children(
      stat(h, {
        iconName: "list",
        label: "Polls",
        value: h.span
          .class("font-mono text-2xl font-medium tracking-tight")
          .children(String(presentation.polls.length)),
        sub: `${countOf("active")} active · ${countOf("closed")} closed · ${countOf("draft")} draft`
      }),
      activePollStat(h, { maybeActive, model }),
      stat(h, {
        iconName: "message",
        label: "Responses",
        value: h.span.class("font-mono text-2xl font-medium tracking-tight").children(String(totalResponses)),
        sub: "across every Poll"
      }),
      stat(h, {
        iconName: "qr",
        label: "Join Code",
        value: Option.match(model.maybePresenter, {
          onNone: () => h.span.class("font-mono text-2xl text-subtle-foreground").children("…"),
          onSome: (presenter) => joinCode(h, { joinCode: presenter.joinCode, busy: model.busy })
        }),
        sub: h.a
          .class("hover:text-foreground hover:underline")
          .attr("href", presentPath(presentation.id))
          .children("Show on the Presenter View")
      })
    )
  }
)

const activePollStat = DashboardPageDef.fragment(
  (h, { maybeActive, model }: { readonly maybeActive: Option.Option<[Poll, number]>; readonly model: Model }) =>
    Option.match(maybeActive, {
      onNone: () =>
        stat(h, {
          iconName: "radio",
          label: "Active Poll",
          value: h.span.class("block text-sm font-medium text-subtle-foreground").children("None"),
          sub: "Activate a Poll to start"
        }),
      onSome: ([active, index]) =>
        stat(h, {
          iconName: "radio",
          label: "Active Poll",
          value: h.span
            .class("block truncate text-sm font-medium")
            .attr("title", active.question)
            .children(h.span.class("font-mono text-brand").children(`#${index + 1}`), ` · ${active.question}`),
          sub: `${liveCount(active, model)} responses so far`,
          highlight: true
        })
    })
)

const joinCode = DashboardPageDef.fragment(
  (h, { joinCode, busy }: { readonly joinCode: string; readonly busy: boolean }) =>
    h.div.class("group flex min-w-0 items-center gap-1").children(
      h.span
        .class("min-w-0 truncate font-mono text-lg leading-8 font-medium tracking-[0.04em] text-brand")
        .attr("title", joinCode)
        .children(joinCode),
      h.button
        .class(button("ghost", "iconSm"), "shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100")
        .attr("type", "button")
        .attr("title", "Change the Join Code")
        .attr("aria-label", "Change the Join Code")
        .disabled(busy)
        .on("click", () => Message.ClickedChangeJoinCode({ joinCode }))
        .children(icon(h, "pencil").class("size-3.5"))
    )
)

const stat = DashboardPageDef.fragment(
  (
    h,
    {
      iconName,
      label,
      value,
      sub,
      highlight = false
    }: {
      readonly iconName: IconName
      readonly label: string
      readonly value: View.Input<Message>
      readonly sub: View.Input<Message>
      readonly highlight?: boolean
    }
  ) =>
    h.div
      .class(
        "min-w-0 px-4 py-3.5 [&+&]:border-l [&+&]:border-border max-sm:[&:nth-child(3)]:border-l-0 max-sm:[&:nth-child(n+3)]:border-t"
      )
      .children(
        h.div
          .class("flex items-center gap-1.5 text-xs font-medium text-muted-foreground")
          .children(icon(h, iconName).class("size-3.5", highlight ? "text-brand" : "text-subtle-foreground"), label),
        h.div.class("mt-2").children(value),
        h.div.class("mt-0.5 truncate text-xs text-subtle-foreground").children(sub)
      )
)
