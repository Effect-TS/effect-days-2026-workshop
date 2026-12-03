import { Icon } from "#components/Icon"
import { button, input, label } from "#components/Styles"
import { Confirmation, kindLabel, responseCountLabel } from "#domain/Presentations"
import type { PollKind } from "@workshop/domain"
import { Array } from "effect"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"

/** What every dialog takes: whether its submit is disabled, and what submitting and cancelling send. */
interface DialogOptions<M> {
  /** True while an action runs: the submit button is disabled. */
  readonly busy: boolean
  readonly onSubmit: M
  readonly onCancel: M
}

/** Naming a new Presentation. */
export const NewPresentationDialog = <M>(
  h: Html.H<M>,
  options: DialogOptions<M> & { readonly title: string; readonly onTitle: (title: string) => M }
) =>
  DialogFrame(h, {
    ...options,
    children: [
      Heading(h, "New Presentation"),
      h.div.class("flex flex-col gap-1.5").children(
        h.label.class(label).attr("for", "new-title").children("Title"),
        h.input
          .class(input)
          .attr("id", "new-title")
          .attr("type", "text")
          .attr("autofocus", "")
          .attr("placeholder", "Effect Days 2026 — Workshop")
          .value(options.title)
          .on("input", ({ value }) => options.onTitle(value))
      ),
      Footer(h, { ...options, submit: "Create Presentation", variant: "primary" })
    ]
  })

/** Adding a Poll, or editing one. A Multiple Choice Poll with Responses keeps its options until they're cleared. */
export const PollFormDialog = <M>(
  h: Html.H<M>,
  options: DialogOptions<M> & {
    readonly adding: boolean
    readonly kind: PollKind
    readonly question: string
    /** One option label per line. */
    readonly options: string
    readonly optionsLocked: boolean
    readonly onKind: (kind: PollKind) => M
    readonly onQuestion: (question: string) => M
    readonly onOptions: (options: string) => M
  }
) => {
  const kindPicker = h.div
    .class("inline-flex self-start rounded-md border border-border p-0.5")
    .attr("role", "group")
    .attr("aria-label", "Kind")
    .children(
      Array.map(["multipleChoice", "wordCloud"] as const, (kind) =>
        h.button
          .class(
            "inline-flex cursor-pointer items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium",
            options.kind === kind ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
          )
          .attr("type", "button")
          .attr("aria-pressed", `${options.kind === kind}`)
          .on("click", () => options.onKind(kind))
          .children(Icon(h, kind === "wordCloud" ? "cloud" : "list").class("size-3.5"), kindLabel(kind)))
    )

  const optionsField = h.div.class("flex flex-col gap-1.5").children(
    h.label.class(label).attr("for", "poll-options").children("Options, 2 to 10, one per line"),
    h.textarea
      .class(input, "font-mono")
      .attr("id", "poll-options")
      .attr("rows", "5")
      .disabled(options.optionsLocked)
      .value(options.options)
      .on("input", ({ value }) => options.onOptions(value)),
    options.optionsLocked
      ? h.p
        .class("flex items-center gap-1.5 text-xs text-subtle-foreground")
        .children(
          Icon(h, "lock").class("size-3.5"),
          "This Poll has Responses, so only its question can change until you Clear Responses."
        )
      : null
  )

  return DialogFrame(h, {
    ...options,
    children: [
      Heading(h, options.adding ? `Add a ${kindLabel(options.kind)} Poll` : "Edit Poll"),
      options.adding ? kindPicker : null,
      h.div.class("flex flex-col gap-1.5").children(
        h.label.class(label).attr("for", "poll-question").children("Question"),
        h.input
          .class(input)
          .attr("id", "poll-question")
          .attr("type", "text")
          .attr("autofocus", "")
          .value(options.question)
          .on("input", ({ value }) => options.onQuestion(value))
      ),
      options.kind === "wordCloud"
        ? h.p.class("text-xs text-subtle-foreground").children("Participants answer in their own words.")
        : optionsField,
      Footer(h, { ...options, submit: options.adding ? "Add Poll" : "Save", variant: "primary" })
    ]
  })
}

/** Confirming a destructive action. */
export const ConfirmDialog = <M>(
  h: Html.H<M>,
  options: DialogOptions<M> & { readonly confirmation: Confirmation }
) => {
  const { action, detail, title } = confirmationText(options.confirmation)

  return DialogFrame(h, {
    ...options,
    children: [
      Heading(h, title),
      h.p.class("text-muted-foreground").children(detail),
      Footer(h, { ...options, submit: action, variant: "danger" })
    ]
  })
}

/** A new Join Code being typed. Saving it signs every Participant out. */
export const JoinCodeDialog = <M>(
  h: Html.H<M>,
  options: DialogOptions<M> & { readonly joinCode: string; readonly onJoinCode: (joinCode: string) => M }
) =>
  DialogFrame(h, {
    ...options,
    children: [
      Heading(h, "Change the Join Code"),
      h.div.class("flex flex-col gap-1.5").children(
        h.label.class(label).attr("for", "join-code").children("New Join Code"),
        h.input
          .class(input, "font-mono")
          .attr("id", "join-code")
          .attr("type", "text")
          .attr("autofocus", "")
          .attr("autocomplete", "off")
          .attr("spellcheck", "false")
          .value(options.joinCode)
          .on("input", ({ value }) => options.onJoinCode(value))
      ),
      h.p
        .class("text-muted-foreground")
        .children(
          "Everyone who has joined is signed out and must scan the new QR code. Their Responses stay. Saving the same code signs everyone out too."
        ),
      Footer(h, { ...options, submit: "Change Join Code", variant: "danger" })
    ]
  })

/**
 * A dialog as a modal: Escape and the Cancel button close it, and its form
 * submits with Enter.
 */
const DialogFrame = <M, C extends View.Children<M>>(
  h: Html.H<M>,
  options: { readonly onSubmit: M; readonly onCancel: M; readonly children: C }
) =>
  h.dialog
    .modal(true)
    .attr("aria-labelledby", "dialog-title")
    .class(
      "m-auto w-[min(440px,calc(100vw-32px))] rounded-xl border border-border bg-card p-0 font-sans text-[13px] text-foreground shadow-2xl"
    )
    .on("cancel", () => options.onCancel)
    .children(
      h.form
        .class("flex flex-col gap-4 p-5")
        .on("submit", () => options.onSubmit)
        .children(options.children)
    )

const Heading = <M>(h: Html.H<M>, text: string) =>
  h.h2.attr("id", "dialog-title").class("text-base font-semibold tracking-tight").children(text)

const Footer = <M>(
  h: Html.H<M>,
  options: {
    readonly busy: boolean
    readonly onCancel: M
    readonly submit: string
    readonly variant: "primary" | "danger"
  }
) =>
  h.div.class("mt-1 flex justify-end gap-2").children(
    h.button
      .class(button("ghost"))
      .attr("type", "button")
      .on("click", () => options.onCancel)
      .children("Cancel"),
    h.button.class(button(options.variant)).attr("type", "submit").disabled(options.busy).children(options.submit)
  )

/** The words of a confirmation: its heading, what it does, and its button. */
const confirmationText = Confirmation.match({
  DeletePresentation: ({ title }) => ({
    title: "Delete this Presentation?",
    detail: `"${title}" and all its Polls and their Responses will be deleted.`,
    action: "Delete Presentation"
  }),
  DeletePoll: ({ question, responseCount }) => ({
    title: "Delete this Poll?",
    detail: `"${question}" and its ${responseCountLabel(responseCount)} will be deleted.`,
    action: "Delete Poll"
  }),
  ClearResponses: ({ question, responseCount }) => ({
    title: "Clear this Poll's Responses?",
    detail: `${responseCountLabel(responseCount)} to "${question}" will be removed. This can't be undone.`,
    action: "Clear Responses"
  })
})
