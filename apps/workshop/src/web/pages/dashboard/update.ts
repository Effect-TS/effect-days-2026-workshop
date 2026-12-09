import {
  ActivatePoll,
  ClosePoll,
  RevealResults,
  StartTimedPoll,
  ToggleTheme
} from "#commands"
import type { ActionFailure } from "#domain"
import { Option } from "effect"
import { Command } from "effect/ui"
import { evolve, type EvolveFields } from "effect/ui/UiStruct"
import {
  ChangeJoinCode,
  confirmationCommand,
  CreatePresentation,
  pollFormCommand,
  RenamePresentation,
  ReorderPolls,
  reportFailure,
  SetHiddenResults
} from "./commands.ts"
import {
  DashboardDialog,
  DashboardPageDef,
  type DashboardPageUpdate,
  type PollForm
} from "./definition.ts"

const startedAction = ($: DashboardPageUpdate) =>
  $.evolve({ maybeFailure: Option.none() })

const failedAction = ($: DashboardPageUpdate, failure: ActionFailure) =>
  $.evolve({ maybeFailure: Option.some(failure) })

const openedDialog = ($: DashboardPageUpdate, dialog: DashboardDialog) =>
  $.evolve({
    maybeFailure: Option.none(),
    maybeRenaming: Option.none(),
    maybeDialog: Option.some(dialog)
  })

const closedDialog = ($: DashboardPageUpdate) =>
  $.evolve({ maybeDialog: Option.none() })

const editedPollForm = (
  $: DashboardPageUpdate,
  fields: EvolveFields<PollForm>
) =>
  $.evolve({
    maybeDialog: Option.map((dialog) =>
      DashboardDialog.is("PollForm")(dialog) ? evolve(dialog, fields) : dialog
    )
  })

export const update = DashboardPageDef.update({
  ClickedPoll: ($, { pollId }) =>
    $.evolve({ maybeSelectedPollId: Option.some(pollId) }),

  PickedPollFilter: ($, { filter }) => $.evolve({ filter }),

  ClickedToggleTheme: ($) => $.run(ToggleTheme.make({}).pipe(Command.asNoop)),

  ClickedNewPresentation: ($) =>
    openedDialog($, DashboardDialog.NewPresentation({ title: "" })),

  UpdatedNewTitle: ($, { title }) =>
    $.evolve({
      maybeDialog: Option.map((dialog) =>
        DashboardDialog.is("NewPresentation")(dialog)
          ? evolve(dialog, { title })
          : dialog
      )
    }),

  ClickedRename: ($, { presentationId, title }) =>
    $.evolve({
      maybeFailure: Option.none(),
      maybeDialog: Option.none(),
      maybeRenaming: Option.some({ presentationId, title })
    }),

  UpdatedRenameTitle: ($, { title }) =>
    $.evolve({ maybeRenaming: Option.map(evolve({ title })) }),

  SubmittedRenameForm: ($) =>
    Option.match($.model.maybeRenaming, {
      onNone: () => $.model,
      onSome: (renaming) =>
        startedAction($).run(RenamePresentation.make(renaming))
    }),

  ClickedAddPoll: ($, { kind, presentationId }) =>
    openedDialog(
      $,
      DashboardDialog.PollForm({
        presentationId,
        maybePollId: Option.none(),
        kind,
        question: "",
        options: "",
        optionsLocked: false
      })
    ),

  ClickedEditPoll: ($, { poll }) =>
    openedDialog(
      $,
      DashboardDialog.PollForm({
        presentationId: poll.presentationId,
        maybePollId: Option.some(poll.id),
        kind: poll.kind,
        question: poll.question,
        options: poll.options,
        optionsLocked: poll.kind === "multipleChoice" && poll.responseCount > 0
      })
    ),

  PickedPollKind: ($, { kind }) => editedPollForm($, { kind }),

  UpdatedPollQuestion: ($, { question }) => editedPollForm($, { question }),

  UpdatedPollOptions: ($, { options }) => editedPollForm($, { options }),

  SubmittedDialogForm: ($) =>
    Option.match($.model.maybeDialog, {
      onNone: () => $.model,
      onSome: DashboardDialog.match({
        NewPresentation: ({ title }) =>
          startedAction($).run(CreatePresentation.make({ title })),

        PollForm: (form) => startedAction($).run(pollFormCommand(form)),

        Confirm: ({ confirmation }) =>
          startedAction($).run(confirmationCommand(confirmation)),

        JoinCode: ({ joinCode }) =>
          startedAction($).run(ChangeJoinCode.make({ joinCode }))
      })
    }),

  ClickedActivatePoll: ($, { pollId }) =>
    startedAction($).run(ActivatePoll.make({ pollId }).pipe(reportFailure)),

  ClickedClosePoll: ($, { pollId }) =>
    startedAction($).run(ClosePoll.make({ pollId }).pipe(reportFailure)),

  PickedTimerPreset: ($, { seconds }) => $.evolve({ timerSeconds: seconds }),

  ClickedStartTimer: ($, { pollId, seconds }) =>
    startedAction($).run(
      StartTimedPoll.make({ pollId, seconds }).pipe(reportFailure)
    ),

  TickedClock: ($, { now }) => $.evolve({ maybeNow: Option.some(now) }),

  ToggledHiddenResultsSwitch: ($, { hiddenResults, pollId }) =>
    startedAction($).run(
      SetHiddenResults.make({ pollId, hiddenResults }).pipe(reportFailure)
    ),

  ClickedRevealResults: ($, { pollId }) =>
    startedAction($).run(RevealResults.make({ pollId }).pipe(reportFailure)),

  ClickedMovePoll: ($, { pollIds, presentationId }) =>
    startedAction($).run(
      ReorderPolls.make({ presentationId, pollIds }).pipe(reportFailure)
    ),

  ClickedDestructive: ($, { confirmation }) =>
    openedDialog($, DashboardDialog.Confirm({ confirmation })),

  ClickedChangeJoinCode: ($, { joinCode }) =>
    openedDialog($, DashboardDialog.JoinCode({ joinCode })),

  UpdatedJoinCode: ($, { joinCode }) =>
    $.evolve({
      maybeDialog: Option.map((dialog) =>
        DashboardDialog.is("JoinCode")(dialog)
          ? evolve(dialog, { joinCode })
          : dialog
      )
    }),

  RequestedCloseDialog: ($) =>
    $.evolve({ maybeFailure: Option.none(), maybeDialog: Option.none() }),

  RequestedCloseRename: ($) =>
    $.evolve({ maybeFailure: Option.none(), maybeRenaming: Option.none() }),

  ClickedDismissError: ($) => $.evolve({ maybeFailure: Option.none() }),

  SucceededCreatePresentation: closedDialog,

  FailedCreatePresentation: ($, { failure }) => failedAction($, failure),

  SucceededRenamePresentation: ($) =>
    $.evolve({ maybeRenaming: Option.none() }),

  FailedRenamePresentation: ($, { failure }) => failedAction($, failure),

  SucceededDeletePresentation: closedDialog,

  FailedDeletePresentation: ($, { failure }) => failedAction($, failure),

  SucceededAddMultipleChoicePoll: closedDialog,

  FailedAddMultipleChoicePoll: ($, { failure }) => failedAction($, failure),

  SucceededAddWordCloudPoll: closedDialog,

  FailedAddWordCloudPoll: ($, { failure }) => failedAction($, failure),

  SucceededEditPoll: closedDialog,

  FailedEditPoll: ($, { failure }) => failedAction($, failure),

  SucceededDeletePoll: closedDialog,

  FailedDeletePoll: ($, { failure }) => failedAction($, failure),

  SucceededClearResponses: closedDialog,

  FailedClearResponses: ($, { failure }) => failedAction($, failure),

  SucceededChangeJoinCode: closedDialog,

  FailedChangeJoinCode: ($, { failure }) => failedAction($, failure),

  FailedPollAction: ($, { failure }) => failedAction($, failure)
})
