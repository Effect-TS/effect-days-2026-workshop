import { formDialog, icon, input, label, textField } from "#components"
import { Confirmation, kindLabel, responseCountLabel } from "#domain"
import { Option } from "effect"
import { Field } from "effect/ui/kit"
import {
  DashboardDialog,
  DashboardPageDef,
  DashboardPageMessage,
  type PollForm
} from "./definition.ts"
import { type Segment, segmentedControl } from "./segmentedControl.ts"

const frame = (busy: boolean) => ({
  busy,
  onSubmit: DashboardPageMessage.SubmittedDialogForm(),
  onClose: DashboardPageMessage.RequestedCloseDialog()
})

const KINDS: ReadonlyArray<Segment> = [
  {
    value: "multipleChoice",
    text: kindLabel("multipleChoice"),
    icon: "list",
    onPick: DashboardPageMessage.PickedPollKind({ kind: "multipleChoice" })
  },
  {
    value: "wordCloud",
    text: kindLabel("wordCloud"),
    icon: "cloud",
    onPick: DashboardPageMessage.PickedPollKind({ kind: "wordCloud" })
  }
]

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

const newPresentationDialog = DashboardPageDef.fragment((
  h,
  { busy, title }: { readonly title: string; readonly busy: boolean }
) =>
  formDialog(h, {
    ...frame(busy),
    key: "NewPresentation",
    role: "dialog",
    title: "New Presentation",
    submit: "Create Presentation",
    variant: "primary",
    body: (dialog) => [
      textField(h, {
        key: "title",
        label: "Title",
        value: title,
        onUpdate: (title) => DashboardPageMessage.UpdatedNewTitle({ title }),
        element: dialog.initialFocus(h.input).attr(
          "placeholder",
          "Effect Days 2026 — Workshop"
        )
      })
    ]
  })
)

const pollOptionsField = DashboardPageDef.fragment((
  h,
  { locked, options }: { readonly options: string; readonly locked: boolean }
) =>
  Field(h, {
    key: "options",
    props: { disabled: locked, described: locked },
    view: (field) =>
      field.root(h.div.class("flex flex-col gap-1.5")).children(
        field.label(h.label.class(label)).children(
          "Options, 2 to 10, one per line"
        ),
        field.control(h.textarea)
          .class(input, "font-mono")
          .attr("rows", "5")
          .value(options)
          .on(
            "input",
            ({ value }) =>
              DashboardPageMessage.UpdatedPollOptions({ options: value })
          ),
        locked &&
          field.description(
            h.p.class(
              "flex items-center gap-1.5 text-xs text-subtle-foreground"
            )
          ).children(
            icon(h, "lock").class("size-3.5"),
            "This Poll has Responses, so only its question can change until you Clear Responses."
          )
      )
  })
)

const pollFormDialog = DashboardPageDef.fragment((
  h,
  { busy, form }: { readonly form: PollForm; readonly busy: boolean }
) => {
  const adding = Option.isNone(form.maybePollId)

  return formDialog(h, {
    ...frame(busy),
    key: "PollForm",
    role: "dialog",
    title: adding ? `Add a ${kindLabel(form.kind)} Poll` : "Edit Poll",
    submit: adding ? "Add Poll" : "Save",
    variant: "primary",
    body: (dialog) => [
      adding &&
      segmentedControl(h, {
        key: "kind",
        label: "Kind",
        segments: KINDS,
        value: form.kind,
        size: "md",
        className: "self-start"
      }),
      textField(h, {
        key: "question",
        label: "Question",
        value: form.question,
        onUpdate: (question) =>
          DashboardPageMessage.UpdatedPollQuestion({ question }),
        element: dialog.initialFocus(h.input)
      }),
      form.kind === "wordCloud"
        ? h.p.class("text-xs text-subtle-foreground").children(
          "Participants answer in their own words."
        )
        : pollOptionsField(h, {
          options: form.options,
          locked: form.optionsLocked
        })
    ]
  })
})

const confirmDialog = DashboardPageDef.fragment((
  h,
  { busy, confirmation }: {
    readonly confirmation: Confirmation
    readonly busy: boolean
  }
) => {
  const { action, detail, title } = confirmationText(confirmation)

  return formDialog(h, {
    ...frame(busy),
    key: "Confirm",
    role: "alert",
    title,
    submit: action,
    variant: "danger",
    body: (dialog) => [
      dialog.description(h.p.class("text-muted-foreground")).children(detail)
    ]
  })
})

const joinCodeDialog = DashboardPageDef.fragment((
  h,
  { busy, joinCode }: { readonly joinCode: string; readonly busy: boolean }
) =>
  formDialog(h, {
    ...frame(busy),
    key: "JoinCode",
    role: "dialog",
    title: "Change the Join Code",
    submit: "Change Join Code",
    variant: "danger",
    body: (dialog) => [
      textField(h, {
        key: "joinCode",
        label: "New Join Code",
        value: joinCode,
        onUpdate: (joinCode) =>
          DashboardPageMessage.UpdatedJoinCode({ joinCode }),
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
)

export const dialogView = DashboardPageDef.fragment((
  h,
  { busy, dialog }: { readonly dialog: DashboardDialog; readonly busy: boolean }
) =>
  DashboardDialog.match(dialog, {
    NewPresentation: ({ title }) => newPresentationDialog(h, { title, busy }),
    PollForm: (form) => pollFormDialog(h, { form, busy }),
    Confirm: ({ confirmation }) => confirmDialog(h, { confirmation, busy }),
    JoinCode: ({ joinCode }) => joinCodeDialog(h, { joinCode, busy })
  })
)
