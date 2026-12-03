import { Array, Option } from "effect"
import { icon } from "../ui/Icon.ts"
import { button, input, label } from "../ui/Styles.ts"
import { DashboardPageDef, Dialog, Message, PendingConfirmation, type PollForm } from "./definition.ts"
import { kindLabel, responseCountLabel } from "./derived.ts"

/**
 * The Dashboard's one open dialog, as a modal: Escape and the Cancel button
 * close it, and its form submits with Enter.
 */
export const dashboardDialog = DashboardPageDef.fragment(
  (h, { dialog, busy }: { readonly dialog: Dialog; readonly busy: boolean }) =>
    h.dialog
      .modal(true)
      .attr("aria-labelledby", "dialog-title")
      .class(
        "m-auto w-[min(440px,calc(100vw-32px))] rounded-xl border border-border bg-card p-0 font-sans text-[13px] text-foreground shadow-2xl"
      )
      .on("cancel", () => Message.ClickedCancel())
      .children(
        h.form
          .class("flex flex-col gap-4 p-5")
          .on("submit", () => Message.SubmittedDialog())
          .children(
            ...Dialog.match(dialog, {
              NewPresentation: ({ title }) => newPresentationBody(h, { title, busy }),

              PollForm: (form) => pollFormBody(h, { form, busy }),

              Confirm: ({ pending }) => confirmBody(h, { pending, busy }),

              JoinCode: ({ joinCode }) => joinCodeBody(h, { joinCode, busy })
            })
          )
      )
)

const dialogHeading = DashboardPageDef.fragment((h, text: string) =>
  h.h2.attr("id", "dialog-title").class("text-base font-semibold tracking-tight").children(text)
)

const dialogFooter = DashboardPageDef.fragment(
  (
    h,
    {
      submit,
      variant = "primary",
      busy
    }: { readonly submit: string; readonly variant?: "primary" | "danger"; readonly busy: boolean }
  ) =>
    h.div.class("mt-1 flex justify-end gap-2").children(
      h.button
        .class(button("ghost"))
        .attr("type", "button")
        .on("click", () => Message.ClickedCancel())
        .children("Cancel"),
      h.button.class(button(variant)).attr("type", "submit").disabled(busy).children(submit)
    )
)

const newPresentationBody = DashboardPageDef.fragment(
  (h, { title, busy }: { readonly title: string; readonly busy: boolean }) => [
    dialogHeading(h, "New Presentation"),
    h.div.class("flex flex-col gap-1.5").children(
      h.label.class(label).attr("for", "new-title").children("Title"),
      h.input
        .class(input)
        .attr("id", "new-title")
        .attr("type", "text")
        .attr("autofocus", "")
        .attr("placeholder", "Effect Days 2026 — Workshop")
        .value(title)
        .on("input", ({ value }) => Message.ChangedNewTitle({ value }))
    ),
    dialogFooter(h, { submit: "Create Presentation", busy })
  ]
)

const pollFormBody = DashboardPageDef.fragment(
  (h, { form, busy }: { readonly form: PollForm; readonly busy: boolean }) => {
    const adding = Option.isNone(form.maybePollId)

    return [
      dialogHeading(h, adding ? `Add a ${kindLabel(form.kind)} Poll` : "Edit Poll"),
      adding ? kindPicker(h, form) : null,
      h.div.class("flex flex-col gap-1.5").children(
        h.label.class(label).attr("for", "poll-question").children("Question"),
        h.input
          .class(input)
          .attr("id", "poll-question")
          .attr("type", "text")
          .attr("autofocus", "")
          .value(form.question)
          .on("input", ({ value }) => Message.ChangedPollQuestion({ value }))
      ),
      form.kind === "wordCloud"
        ? h.p.class("text-xs text-subtle-foreground").children("Participants answer in their own words.")
        : optionsField(h, form),
      dialogFooter(h, { submit: adding ? "Add Poll" : "Save", busy })
    ]
  }
)

const kindPicker = DashboardPageDef.fragment((h, form: PollForm) =>
  h.div
    .class("inline-flex self-start rounded-md border border-border p-0.5")
    .attr("role", "group")
    .attr("aria-label", "Kind")
    .children(
      ...Array.map(["multipleChoice", "wordCloud"] as const, (kind) =>
        h.button
          .class(
            "inline-flex cursor-pointer items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium",
            form.kind === kind ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
          )
          .attr("type", "button")
          .attr("aria-pressed", `${form.kind === kind}`)
          .on("click", () => Message.ChangedPollKind({ kind }))
          .children(icon(h, kind === "wordCloud" ? "cloud" : "list").class("size-3.5"), kindLabel(kind))
      )
    )
)

const optionsField = DashboardPageDef.fragment((h, form: PollForm) =>
  h.div.class("flex flex-col gap-1.5").children(
    h.label.class(label).attr("for", "poll-options").children("Options, 2 to 10, one per line"),
    h.textarea
      .class(input, "font-mono")
      .attr("id", "poll-options")
      .attr("rows", "5")
      .disabled(form.optionsLocked)
      .value(form.options)
      .on("input", ({ value }) => Message.ChangedPollOptions({ value })),
    form.optionsLocked
      ? h.p
          .class("flex items-center gap-1.5 text-xs text-subtle-foreground")
          .children(
            icon(h, "lock").class("size-3.5"),
            "This Poll has Responses, so only its question can change until you Clear Responses."
          )
      : null
  )
)

const confirmBody = DashboardPageDef.fragment(
  (h, { pending, busy }: { readonly pending: PendingConfirmation; readonly busy: boolean }) => {
    const { title, detail, action } = confirmationText(pending)

    return [
      dialogHeading(h, title),
      h.p.class("text-muted-foreground").children(detail),
      dialogFooter(h, { submit: action, variant: "danger", busy })
    ]
  }
)

const joinCodeBody = DashboardPageDef.fragment(
  (h, { joinCode, busy }: { readonly joinCode: string; readonly busy: boolean }) => [
    dialogHeading(h, "Change the Join Code"),
    h.div.class("flex flex-col gap-1.5").children(
      h.label.class(label).attr("for", "join-code").children("New Join Code"),
      h.input
        .class(input, "font-mono")
        .attr("id", "join-code")
        .attr("type", "text")
        .attr("autofocus", "")
        .attr("autocomplete", "off")
        .attr("spellcheck", "false")
        .value(joinCode)
        .on("input", ({ value }) => Message.ChangedJoinCode({ value }))
    ),
    h.p
      .class("text-muted-foreground")
      .children(
        "Everyone who has joined is signed out and must scan the new QR code. Their Responses stay. Saving the same code signs everyone out too."
      ),
    dialogFooter(h, { submit: "Change Join Code", variant: "danger", busy })
  ]
)

/** The confirmation dialog's title, what will be lost, and its button's label. */
function confirmationText(pending: PendingConfirmation): {
  readonly title: string
  readonly detail: string
  readonly action: string
} {
  return PendingConfirmation.match(pending, {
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
}
