import { Option } from "effect"
import { Command } from "effect/ui"
import { evolve, type EvolveFields } from "effect/ui/UiStruct"
import {
  type ActionResult,
  ActivatePoll,
  AddMultipleChoicePoll,
  AddWordCloudPoll,
  ChangeJoinCode,
  ClearResponses,
  ClosePoll,
  CreatePresentation,
  DeletePoll,
  DeletePresentation,
  EditPoll,
  RenamePresentation,
  ReorderPolls,
  RevealResults,
  SetHiddenResults
} from "../Commands.ts"
import * as LiveStream from "../LiveStream.ts"
import { ToggleTheme } from "../Theme.ts"
import { DashboardPageDef, Dialog, Message, type Model, PendingConfirmation, type PollForm } from "./definition.ts"
import { ofPresentation, parseOptions } from "./derived.ts"
import type { UpdateOf } from "../ui/UpdateOf.ts"

/** A command has started: buttons disable, and the last error clears. */
const startedCommand = { busy: true, maybeError: Option.none() } satisfies EvolveFields<Model>

const completedPollAction = (result: ActionResult) => Message.CompletedPollAction({ result })

const completedDialog = (result: ActionResult) => Message.CompletedDialog({ result })

/** Opens `dialog` in place of any other, and stops renaming. */
const openedDialog = (dialog: Dialog) =>
  ({
    maybeError: Option.none(),
    maybeRenaming: Option.none(),
    maybeDialog: Option.some(dialog)
  }) satisfies EvolveFields<Model>

/** Changes the open Poll form's fields, if the Poll form is open. */
const changedPollForm = (fields: EvolveFields<PollForm>) =>
  ({
    maybeDialog: Option.map((dialog) => (Dialog.is("PollForm")(dialog) ? evolve(dialog, fields) : dialog))
  }) satisfies EvolveFields<Model>

const handlers = DashboardPageDef.update({
  ClickedSelectPoll: ($, { pollId }) =>
    Option.contains($.model.maybeSelectedPollId, pollId)
      ? $.model
      : $.evolve({ maybeSelectedPollId: Option.some(pollId) }),

  ClickedFilter: ($, { filter }) => $.evolve({ filter }),

  ClickedToggleTheme: ($) =>
    $.run(Command.map(ToggleTheme.make({}), (theme) => Message.CompletedToggleTheme({ theme }))),

  CompletedToggleTheme: ($) => $.model,

  ClickedNewPresentation: ($) => $.evolve(openedDialog(Dialog.NewPresentation({ title: "" }))),

  ChangedNewTitle: ($, { value }) =>
    $.evolve({
      maybeDialog: Option.map((dialog) =>
        Dialog.is("NewPresentation")(dialog) ? evolve(dialog, { title: value }) : dialog
      )
    }),

  ClickedRename: ($, { presentationId, title }) =>
    $.evolve({
      maybeError: Option.none(),
      maybeDialog: Option.none(),
      maybeRenaming: Option.some({ presentationId, title })
    }),

  ChangedRenameTitle: ($, { value }) =>
    $.evolve({ maybeRenaming: Option.map((renaming) => evolve(renaming, { title: value })) }),

  SubmittedRename: ($) =>
    Option.match($.model.maybeRenaming, {
      onNone: () => $.model,

      onSome: (renaming) =>
        $.evolve(startedCommand).run(
          Command.map(RenamePresentation.make(renaming), (result) => Message.CompletedRename({ result }))
        )
    }),

  ClickedAddPoll: ($, { presentationId, kind }) =>
    $.evolve(
      openedDialog(
        Dialog.PollForm({
          presentationId,
          maybePollId: Option.none(),
          kind,
          question: "",
          options: "",
          optionsLocked: false
        })
      )
    ),

  ClickedEditPoll: ($, { poll }) =>
    $.evolve(
      openedDialog(
        Dialog.PollForm({
          presentationId: poll.presentationId,
          maybePollId: Option.some(poll.id),
          kind: poll.kind,
          question: poll.question,
          options: poll.options,
          optionsLocked: poll.kind === "multipleChoice" && poll.responseCount > 0
        })
      )
    ),

  ChangedPollKind: ($, { kind }) => $.evolve(changedPollForm({ kind })),

  ChangedPollQuestion: ($, { value }) => $.evolve(changedPollForm({ question: value })),

  ChangedPollOptions: ($, { value }) => $.evolve(changedPollForm({ options: value })),

  SubmittedDialog: ($) =>
    Option.match($.model.maybeDialog, {
      onNone: () => $.model,

      onSome: (dialog) => $.evolve(startedCommand).run(Command.map(dialogCommand(dialog), completedDialog))
    }),

  ClickedActivatePoll: ($, { pollId }) =>
    $.evolve(startedCommand).run(Command.map(ActivatePoll.make({ pollId }), completedPollAction)),

  ClickedClosePoll: ($, { pollId }) =>
    $.evolve(startedCommand).run(Command.map(ClosePoll.make({ pollId }), completedPollAction)),

  ClickedHiddenResults: ($, { pollId, hiddenResults }) =>
    $.evolve(startedCommand).run(Command.map(SetHiddenResults.make({ pollId, hiddenResults }), completedPollAction)),

  ClickedRevealResults: ($, { pollId }) =>
    $.evolve(startedCommand).run(Command.map(RevealResults.make({ pollId }), completedPollAction)),

  ClickedMovePoll: ($, { presentationId, pollIds }) =>
    $.evolve(startedCommand).run(Command.map(ReorderPolls.make({ presentationId, pollIds }), completedPollAction)),

  ClickedDestructive: ($, { pending }) => $.evolve(openedDialog(Dialog.Confirm({ pending }))),

  ClickedChangeJoinCode: ($, { joinCode }) => $.evolve(openedDialog(Dialog.JoinCode({ joinCode }))),

  ChangedJoinCode: ($, { value }) =>
    $.evolve({
      maybeDialog: Option.map((dialog) =>
        Dialog.is("JoinCode")(dialog) ? evolve(dialog, { joinCode: value }) : dialog
      )
    }),

  ClickedCancel: ($) =>
    $.evolve({ maybeRenaming: Option.none(), maybeDialog: Option.none(), maybeError: Option.none() }),

  ClickedDismissError: ($) => $.evolve({ maybeError: Option.none() }),

  CompletedPollAction: ($, { result }) =>
    $.evolve({ busy: false, maybeError: result.ok ? Option.none() : Option.some(result.error) }),

  CompletedDialog: ($, { result }) =>
    result.ok
      ? $.evolve({ busy: false, maybeDialog: Option.none() })
      : $.evolve({ busy: false, maybeError: Option.some(result.error) }),

  CompletedRename: ($, { result }) =>
    result.ok
      ? $.evolve({ busy: false, maybeRenaming: Option.none() })
      : $.evolve({ busy: false, maybeError: Option.some(result.error) }),

  ReceivedPresenter: ($, { snapshot }) =>
    LiveStream.isNewer(snapshot, ofPresentation($.model.maybePresenter, snapshot.presentationId))
      ? $.evolve({ maybePresenter: Option.some(snapshot) })
      : $.model,

  ReceivedPollResults: ($, { snapshot }) => {
    const maybeSamePoll = Option.filter($.model.maybeInspected, (inspected) => inspected.pollId === snapshot.pollId)

    return LiveStream.isNewer(snapshot, maybeSamePoll) ? $.evolve({ maybeInspected: Option.some(snapshot) }) : $.model
  }
})

/** One handler per message, behind a named `$` type so the export's type can be written out. */
export function update($: UpdateOf<typeof DashboardPageDef>, message: Message) {
  return handlers($, message)
}

/** What submitting the open dialog does. */
function dialogCommand(dialog: Dialog) {
  return Dialog.match(dialog, {
    NewPresentation: ({ title }) => CreatePresentation.make({ title }),

    PollForm: (form) => pollFormCommand(form),

    Confirm: ({ pending }) => confirmedCommand(pending),

    JoinCode: ({ joinCode }) => ChangeJoinCode.make({ joinCode })
  })
}

/** Saves the Poll form: edits the Poll it names, else adds a Poll of its kind. */
function pollFormCommand(form: PollForm) {
  return Option.match(form.maybePollId, {
    onSome: (pollId) => EditPoll.make({ pollId, question: form.question, options: parseOptions(form.options) }),
    onNone: () =>
      form.kind === "wordCloud"
        ? AddWordCloudPoll.make({ presentationId: form.presentationId, question: form.question })
        : AddMultipleChoicePoll.make({
            presentationId: form.presentationId,
            question: form.question,
            options: parseOptions(form.options)
          })
  })
}

/** Runs the destructive action the Facilitator confirmed. */
function confirmedCommand(pending: PendingConfirmation) {
  return PendingConfirmation.match(pending, {
    DeletePresentation: ({ presentationId }) => DeletePresentation.make({ presentationId }),

    DeletePoll: ({ pollId }) => DeletePoll.make({ pollId }),

    ClearResponses: ({ pollId }) => ClearResponses.make({ pollId })
  })
}
