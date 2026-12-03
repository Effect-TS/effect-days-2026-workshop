import { FormDialog } from "#components/FormDialog"
import { Icon } from "#components/Icon"
import { SegmentedControl } from "#components/SegmentedControl"
import { TextAreaField } from "#components/TextAreaField"
import { TextField } from "#components/TextField"
import {
  Confirmation,
  kindLabel,
  responseCountLabel
} from "#domain/Presentations"
import type { PollKind } from "@workshop/domain"
import type { Html } from "effect/ui/html"

/** What every dialog takes: whether its submit is disabled, and what submitting and closing send. */
interface DialogOptions<M> {
  /** True while an action runs: the submit button is disabled. */
  readonly busy: boolean
  readonly onSubmit: M
  /** Escape or Cancel. */
  readonly onClose: M
}

/** Naming a new Presentation. */
export const NewPresentationDialog = <M>(
  h: Html.H<M>,
  options: DialogOptions<M> & {
    readonly title: string
    readonly onTitle: (title: string) => M
  }
) =>
  FormDialog(h, {
    ...options,
    key: "NewPresentation",
    role: "dialog",
    title: "New Presentation",
    submit: "Create Presentation",
    variant: "primary",
    body: (dialog) => [
      TextField(h, {
        key: "title",
        label: "Title",
        value: options.title,
        onUpdate: options.onTitle,
        element: dialog.initialFocus(h.input).attr(
          "placeholder",
          "Effect Days 2026 — Workshop"
        )
      })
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
  const kindPicker = SegmentedControl(h, {
    key: "kind",
    label: "Kind",
    segments: [
      {
        value: "multipleChoice",
        text: kindLabel("multipleChoice"),
        icon: "list"
      },
      { value: "wordCloud", text: kindLabel("wordCloud"), icon: "cloud" }
    ],
    value: options.kind,
    onPick: options.onKind,
    size: "md",
    className: "self-start"
  })

  const optionsField = TextAreaField(h, {
    key: "options",
    label: "Options, 2 to 10, one per line",
    value: options.options,
    rows: 5,
    disabled: options.optionsLocked,
    onUpdate: options.onOptions,
    className: "font-mono",
    description: options.optionsLocked
      ? [
        Icon(h, "lock").class("size-3.5"),
        "This Poll has Responses, so only its question can change until you Clear Responses."
      ]
      : undefined
  })

  return FormDialog(h, {
    ...options,
    key: "PollForm",
    role: "dialog",
    title: options.adding
      ? `Add a ${kindLabel(options.kind)} Poll`
      : "Edit Poll",
    submit: options.adding ? "Add Poll" : "Save",
    variant: "primary",
    body: (dialog) => [
      options.adding ? kindPicker : null,
      TextField(h, {
        key: "question",
        label: "Question",
        value: options.question,
        onUpdate: options.onQuestion,
        element: dialog.initialFocus(h.input)
      }),
      options.kind === "wordCloud"
        ? h.p.class("text-xs text-subtle-foreground").children(
          "Participants answer in their own words."
        )
        : optionsField
    ]
  })
}

/** Confirming a destructive action. */
export const ConfirmDialog = <M>(
  h: Html.H<M>,
  options: DialogOptions<M> & { readonly confirmation: Confirmation }
) => {
  const { action, detail, title } = confirmationText(options.confirmation)

  return FormDialog(h, {
    ...options,
    key: "Confirm",
    role: "alert",
    title,
    submit: action,
    variant: "danger",
    body: (
      dialog
    ) => [
      dialog.description(h.p.class("text-muted-foreground")).children(detail)
    ]
  })
}

/** A new Join Code being typed. Saving it signs every Participant out. */
export const JoinCodeDialog = <M>(
  h: Html.H<M>,
  options: DialogOptions<M> & {
    readonly joinCode: string
    readonly onJoinCode: (joinCode: string) => M
  }
) =>
  FormDialog(h, {
    ...options,
    key: "JoinCode",
    role: "dialog",
    title: "Change the Join Code",
    submit: "Change Join Code",
    variant: "danger",
    body: (dialog) => [
      TextField(h, {
        key: "joinCode",
        label: "New Join Code",
        value: options.joinCode,
        onUpdate: options.onJoinCode,
        element: dialog
          .initialFocus(h.input)
          .class("font-mono")
          .attr("autocomplete", "off")
          .attr("spellcheck", "false")
      }),
      dialog
        .description(h.p.class("text-muted-foreground"))
        .children(
          "Everyone who has joined is signed out and must scan the new QR code. Their Responses stay. Saving the same code signs everyone out too."
        )
    ]
  })

/** The words of a confirmation: its heading, what it does, and its button. */
const confirmationText = Confirmation.match({
  DeletePresentation: ({ title }) => ({
    title: "Delete this Presentation?",
    detail: `"${title}" and all its Polls and their Responses will be deleted.`,
    action: "Delete Presentation"
  }),
  DeletePoll: ({ question, responseCount }) => ({
    title: "Delete this Poll?",
    detail: `"${question}" and its ${
      responseCountLabel(responseCount)
    } will be deleted.`,
    action: "Delete Poll"
  }),
  ClearResponses: ({ question, responseCount }) => ({
    title: "Clear this Poll's Responses?",
    detail: `${
      responseCountLabel(responseCount)
    } to "${question}" will be removed. This can't be undone.`,
    action: "Clear Responses"
  })
})
