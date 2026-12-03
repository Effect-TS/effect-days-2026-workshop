import { Icon } from "#components/Icon"
import { button, input, label } from "#components/Styles"
import {
  DashboardMessage,
  type DashboardModel,
  type Dialog,
  kindLabel,
  type PendingConfirmation,
  responseCountLabel
} from "#domain/Dashboard"
import type { Html } from "effect/ui/html"

/**
 * The Dashboard's one open dialog, as a modal: Escape and the Cancel button
 * close it, and its form submits with Enter.
 */
export const DashboardDialog = (h: Html.H<DashboardMessage>, model: DashboardModel) => {
  const dialog = model.dialog
  if (dialog === null) return null
  return h.dialog
    .modal(true)
    .attr("aria-labelledby", "dialog-title")
    .class(
      "m-auto w-[min(440px,calc(100vw-32px))] rounded-xl border border-border bg-card p-0 font-sans text-[13px] text-foreground shadow-2xl"
    )
    .on("cancel", () => DashboardMessage.ClickedCancel())
    .children(
      h.form
        .class("flex flex-col gap-4 p-5")
        .on("submit", () => DashboardMessage.SubmittedDialog())
        .children(...body(h, dialog, model))
    )
}

function body(h: Html.H<DashboardMessage>, dialog: Dialog, model: DashboardModel) {
  const heading = (text: string) =>
    h.h2.attr("id", "dialog-title").class("text-base font-semibold tracking-tight").children(text)

  const footer = (submit: string, variant: "primary" | "danger" = "primary") =>
    h.div.class("mt-1 flex justify-end gap-2").children(
      h.button
        .class(button("ghost"))
        .attr("type", "button")
        .on("click", () => DashboardMessage.ClickedCancel())
        .children("Cancel"),
      h.button.class(button(variant)).attr("type", "submit").disabled(model.busy).children(submit)
    )

  switch (dialog._tag) {
    case "NewPresentation":
      return [
        heading("New Presentation"),
        h.div.class("flex flex-col gap-1.5").children(
          h.label.class(label).attr("for", "new-title").children("Title"),
          h.input
            .class(input)
            .attr("id", "new-title")
            .attr("type", "text")
            .attr("autofocus", "")
            .attr("placeholder", "Effect Days 2026 — Workshop")
            .value(dialog.title)
            .on("input", ({ value }) => DashboardMessage.ChangedNewTitle({ value }))
        ),
        footer("Create Presentation")
      ]
    case "PollForm": {
      const adding = dialog.pollId === null
      return [
        heading(adding ? `Add a ${kindLabel(dialog.kind)} Poll` : "Edit Poll"),
        adding
          ? h.div
            .class("inline-flex self-start rounded-md border border-border p-0.5")
            .attr("role", "group")
            .attr("aria-label", "Kind")
            .children(
              ...(["multipleChoice", "wordCloud"] as const).map((kind) =>
                h.button
                  .class(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium",
                    dialog.kind === kind ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
                  )
                  .attr("type", "button")
                  .attr("aria-pressed", `${dialog.kind === kind}`)
                  .on("click", () => DashboardMessage.ChangedPollKind({ kind }))
                  .children(Icon(h, kind === "wordCloud" ? "cloud" : "list").class("size-3.5"), kindLabel(kind))
              )
            )
          : null,
        h.div.class("flex flex-col gap-1.5").children(
          h.label.class(label).attr("for", "poll-question").children("Question"),
          h.input
            .class(input)
            .attr("id", "poll-question")
            .attr("type", "text")
            .attr("autofocus", "")
            .value(dialog.question)
            .on("input", ({ value }) => DashboardMessage.ChangedPollQuestion({ value }))
        ),
        dialog.kind === "wordCloud"
          ? h.p.class("text-xs text-subtle-foreground").children("Participants answer in their own words.")
          : h.div.class("flex flex-col gap-1.5").children(
            h.label.class(label).attr("for", "poll-options").children("Options, 2 to 10, one per line"),
            h.textarea
              .class(input, "font-mono")
              .attr("id", "poll-options")
              .attr("rows", "5")
              .disabled(dialog.optionsLocked)
              .value(dialog.options)
              .on("input", ({ value }) => DashboardMessage.ChangedPollOptions({ value })),
            dialog.optionsLocked
              ? h.p
                .class("flex items-center gap-1.5 text-xs text-subtle-foreground")
                .children(
                  Icon(h, "lock").class("size-3.5"),
                  "This Poll has Responses, so only its question can change until you Clear Responses."
                )
              : null
          ),
        footer(adding ? "Add Poll" : "Save")
      ]
    }
    case "Confirm":
      return [
        heading(confirmTitle(dialog.pending)),
        h.p.class("text-muted-foreground").children(confirmDetail(dialog.pending)),
        footer(confirmAction(dialog.pending), "danger")
      ]
    case "JoinCode":
      return [
        heading("Change the Join Code"),
        h.div.class("flex flex-col gap-1.5").children(
          h.label.class(label).attr("for", "join-code").children("New Join Code"),
          h.input
            .class(input, "font-mono")
            .attr("id", "join-code")
            .attr("type", "text")
            .attr("autofocus", "")
            .attr("autocomplete", "off")
            .attr("spellcheck", "false")
            .value(dialog.joinCode)
            .on("input", ({ value }) => DashboardMessage.ChangedJoinCode({ value }))
        ),
        h.p
          .class("text-muted-foreground")
          .children(
            "Everyone who has joined is signed out and must scan the new QR code. Their Responses stay. Saving the same code signs everyone out too."
          ),
        footer("Change Join Code", "danger")
      ]
  }
}

function confirmTitle(pending: PendingConfirmation): string {
  switch (pending.action) {
    case "deletePresentation":
      return "Delete this Presentation?"
    case "deletePoll":
      return "Delete this Poll?"
    case "clearResponses":
      return "Clear this Poll's Responses?"
  }
}

function confirmDetail(pending: PendingConfirmation): string {
  switch (pending.action) {
    case "deletePresentation":
      return `"${pending.title}" and all its Polls and their Responses will be deleted.`
    case "deletePoll":
      return `"${pending.question}" and its ${responseCountLabel(pending.responseCount)} will be deleted.`
    case "clearResponses":
      return `${
        responseCountLabel(pending.responseCount)
      } to "${pending.question}" will be removed. This can't be undone.`
  }
}

function confirmAction(pending: PendingConfirmation): string {
  switch (pending.action) {
    case "deletePresentation":
      return "Delete Presentation"
    case "deletePoll":
      return "Delete Poll"
    case "clearResponses":
      return "Clear Responses"
  }
}
