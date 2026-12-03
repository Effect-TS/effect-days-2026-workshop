import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { presentPath, type PresenterSnapshot, type Presentation } from "@workshop/domain"
import { icon, type IconName } from "../ui/Icon.ts"
import { button, input } from "../ui/Styles.ts"
import { liveCount, liveStatus, Message, type Model } from "./Model.ts"

/** The Presentation's title (renamed in place), its actions and its numbers at a glance. */
export const Overview = (
  h: Html.H<Message>,
  options: { readonly presentation: Presentation; readonly model: Model; readonly presenter: PresenterSnapshot | null }
) => {
  const { presentation, model, presenter } = options
  const statuses = presentation.polls.map((poll) => liveStatus(poll, model))
  const activeIndex = statuses.indexOf("active")
  const active = activeIndex === -1 ? null : presentation.polls[activeIndex]!
  const totalResponses = presentation.polls.reduce((sum, poll) => sum + liveCount(poll, model), 0)
  const countOf = (status: string) => statuses.filter((s) => s === status).length

  const renaming = model.renaming !== null && model.renaming.presentationId === presentation.id ? model.renaming : null

  const title =
    renaming === null
      ? h.h1.class("group flex items-center gap-1.5 text-[26px] leading-tight font-semibold tracking-tight").children(
          h.span.class("min-w-0 truncate").children(presentation.title),
          h.button
            .class(button("ghost", "icon"), "opacity-0 group-hover:opacity-100 focus-visible:opacity-100")
            .attr("type", "button")
            .attr("title", "Rename")
            .attr("aria-label", "Rename Presentation")
            .on("click", () => Message.ClickedRename({ presentationId: presentation.id, title: presentation.title }))
            .children(icon(h, "pencil").class("size-3.5"))
        )
      : h.form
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
            h.button.class(button("primary")).attr("type", "submit").disabled(model.busy).children("Save"),
            h.button
              .class(button("ghost"))
              .attr("type", "button")
              .on("click", () => Message.ClickedCancel())
              .children("Cancel")
          )

  const stat = (
    iconName: IconName,
    label: string,
    value: View.Input<Message>,
    sub: View.Input<Message>,
    highlight = false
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

  return h.div.class("flex flex-col").children(
    model.error === null
      ? null
      : h.div
          .class("mb-5 flex items-start gap-2.5 rounded-md border border-destructive/35 bg-destructive/10 px-3 py-2.5")
          .attr("role", "alert")
          .children(
            icon(h, "alert").class("mt-0.5 text-destructive"),
            h.p.class("flex-1 text-muted-foreground").children(model.error),
            h.button
              .class(button("ghost", "iconSm"))
              .attr("type", "button")
              .attr("aria-label", "Dismiss")
              .on("click", () => Message.ClickedDismissError())
              .children(icon(h, "x").class("size-3.5"))
          ),
    h.div.class("flex flex-wrap items-end gap-4 pb-5").children(
      h.div
        .class("min-w-0 flex-1")
        .children(
          h.p
            .class("mb-2 flex items-center gap-2.5 font-mono text-xs text-subtle-foreground")
            .children(
              active === null
                ? h.span.children("// no poll live")
                : h.span
                    .class("inline-flex items-center gap-1.5 text-brand")
                    .children(h.span.class("live-dot"), "live"),
              h.span.children(`// ${presentation.polls.length} ${presentation.polls.length === 1 ? "poll" : "polls"}`)
            ),
          title
        ),
      h.div.class("flex items-center gap-2").children(
        h.button
          .class(button("danger"))
          .attr("type", "button")
          .disabled(model.busy)
          .on("click", () =>
            Message.ClickedDestructive({
              pending: { action: "deletePresentation", presentationId: presentation.id, title: presentation.title }
            })
          )
          .children(icon(h, "trash").class("size-3.5"), "Delete")
      )
    ),
    h.hr.class("hairline"),
    h.div.class("mt-5 mb-7 grid grid-cols-2 rounded-lg border border-border bg-card/40 sm:grid-cols-4").children(
      stat(
        "list",
        "Polls",
        h.span.class("font-mono text-2xl font-medium tracking-tight").children(String(presentation.polls.length)),
        `${countOf("active")} active · ${countOf("closed")} closed · ${countOf("draft")} draft`
      ),
      stat(
        "radio",
        "Active Poll",
        active === null
          ? h.span.class("block text-sm font-medium text-subtle-foreground").children("None")
          : h.span
              .class("block truncate text-sm font-medium")
              .attr("title", active.question)
              .children(h.span.class("font-mono text-brand").children(`#${activeIndex + 1}`), ` · ${active.question}`),
        active === null ? "Activate a Poll to start" : `${liveCount(active, model)} responses so far`,
        active !== null
      ),
      stat(
        "message",
        "Responses",
        h.span.class("font-mono text-2xl font-medium tracking-tight").children(String(totalResponses)),
        "across every Poll"
      ),
      stat(
        "qr",
        "Join Code",
        presenter === null
          ? h.span.class("font-mono text-2xl text-subtle-foreground").children("…")
          : h.div.class("group flex min-w-0 items-center gap-1").children(
              h.span
                .class("min-w-0 truncate font-mono text-lg leading-8 font-medium tracking-[0.04em] text-brand")
                .attr("title", presenter.joinCode)
                .children(presenter.joinCode),
              h.button
                .class(
                  button("ghost", "iconSm"),
                  "shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                )
                .attr("type", "button")
                .attr("title", "Change the Join Code")
                .attr("aria-label", "Change the Join Code")
                .disabled(model.busy)
                .on("click", () => Message.ClickedChangeJoinCode({ joinCode: presenter.joinCode }))
                .children(icon(h, "pencil").class("size-3.5"))
            ),
        h.a
          .class("hover:text-foreground hover:underline")
          .attr("href", presentPath(presentation.id))
          .children("Show on the Presenter View")
      )
    )
  )
}
