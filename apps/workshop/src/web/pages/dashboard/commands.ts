import { ActivatePoll, ClosePoll, RevealResults } from "#commands"
import { ActionFailure, Confirmation, parseOptions } from "#domain"
import { GetPresentations } from "#queries"
import { annotated, ApiClient, Attr, failingWithActionFailure } from "#services"
import { PollId, PresentationId } from "@workshop/domain"
import { Effect, Option, Schema } from "effect"
import { Command, Component } from "effect/ui"
import { DashboardPageMessage, type PollForm } from "./definition.ts"

export class CreatePresentation extends Command.Service<CreatePresentation>()(
  "dashboard/CreatePresentation",
  {
    args: { title: Schema.String },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ title }) =>
        client.facilitator.createPresentation({ payload: { title } }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededCreatePresentation(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedCreatePresentation({ failure })
          })
        )
    })
  )
}

export class RenamePresentation extends Command.Service<RenamePresentation>()(
  "dashboard/RenamePresentation",
  {
    args: { presentationId: PresentationId, title: Schema.String },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ presentationId, title }) =>
        client.facilitator.renamePresentation({
          params: { presentationId },
          payload: { title }
        }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededRenamePresentation(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedRenamePresentation({ failure })
          }),
          annotated({ [Attr.presentationId]: presentationId })
        )
    })
  )
}

export class DeletePresentation extends Command.Service<DeletePresentation>()(
  "dashboard/DeletePresentation",
  {
    args: { presentationId: PresentationId },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ presentationId }) =>
        client.facilitator.deletePresentation({ params: { presentationId } })
          .pipe(
            failingWithActionFailure,
            Effect.match({
              onSuccess: () =>
                DashboardPageMessage.SucceededDeletePresentation(),
              onFailure: (failure) =>
                DashboardPageMessage.FailedDeletePresentation({ failure })
            }),
            annotated({ [Attr.presentationId]: presentationId })
          )
    })
  )
}

export class AddMultipleChoicePoll
  extends Command.Service<AddMultipleChoicePoll>()(
    "dashboard/AddMultipleChoicePoll",
    {
      args: {
        presentationId: PresentationId,
        question: Schema.String,
        options: Schema.Array(Schema.String)
      },
      success: DashboardPageMessage,
      invalidates: () => [GetPresentations]
    }
  )
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ options, presentationId, question }) =>
        client.facilitator.addMultipleChoicePoll({
          params: { presentationId },
          payload: { question, options }
        }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () =>
              DashboardPageMessage.SucceededAddMultipleChoicePoll(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedAddMultipleChoicePoll({ failure })
          }),
          annotated({
            [Attr.presentationId]: presentationId,
            [Attr.pollKind]: "multipleChoice"
          })
        )
    })
  )
}

export class AddWordCloudPoll
  extends Command.Service<AddWordCloudPoll>()("dashboard/AddWordCloudPoll", {
    args: { presentationId: PresentationId, question: Schema.String },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ presentationId, question }) =>
        client.facilitator.addWordCloudPoll({
          params: { presentationId },
          payload: { question }
        }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededAddWordCloudPoll(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedAddWordCloudPoll({ failure })
          }),
          annotated({
            [Attr.presentationId]: presentationId,
            [Attr.pollKind]: "wordCloud"
          })
        )
    })
  )
}

export class EditPoll
  extends Command.Service<EditPoll>()("dashboard/EditPoll", {
    args: {
      pollId: PollId,
      question: Schema.String,
      options: Schema.Array(Schema.String)
    },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ options, pollId, question }) =>
        client.facilitator.editPoll({
          params: { pollId },
          payload: { question, options }
        }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededEditPoll(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedEditPoll({ failure })
          }),
          annotated({ [Attr.pollId]: pollId })
        )
    })
  )
}

export class DeletePoll
  extends Command.Service<DeletePoll>()("dashboard/DeletePoll", {
    args: { pollId: PollId },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ pollId }) =>
        client.facilitator.deletePoll({ params: { pollId } }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededDeletePoll(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedDeletePoll({ failure })
          }),
          annotated({ [Attr.pollId]: pollId })
        )
    })
  )
}

export class ReorderPolls
  extends Command.Service<ReorderPolls>()("dashboard/ReorderPolls", {
    args: { presentationId: PresentationId, pollIds: Schema.Array(PollId) },
    error: ActionFailure,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ pollIds, presentationId }) =>
        client.facilitator.reorderPolls({
          params: { presentationId },
          payload: { pollIds }
        }).pipe(
          failingWithActionFailure,
          annotated({ [Attr.presentationId]: presentationId })
        )
    })
  )
}

export class ClearResponses
  extends Command.Service<ClearResponses>()("dashboard/ClearResponses", {
    args: { pollId: PollId },
    success: DashboardPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ pollId }) =>
        client.facilitator.clearResponses({ params: { pollId } }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededClearResponses(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedClearResponses({ failure })
          }),
          annotated({ [Attr.pollId]: pollId })
        )
    })
  )
}

export class SetHiddenResults
  extends Command.Service<SetHiddenResults>()("dashboard/SetHiddenResults", {
    args: { pollId: PollId, hiddenResults: Schema.Boolean },
    error: ActionFailure,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ hiddenResults, pollId }) =>
        client.facilitator.setHiddenResults({
          params: { pollId },
          payload: { hiddenResults }
        }).pipe(
          failingWithActionFailure,
          annotated({ [Attr.pollId]: pollId })
        )
    })
  )
}

/**
 * Replaces the Join Code, which signs every Participant out until they join
 * again with the new one. Presenter Views get the new code over their live
 * streams.
 */
export class ChangeJoinCode
  extends Command.Service<ChangeJoinCode>()("dashboard/ChangeJoinCode", {
    args: { joinCode: Schema.String },
    success: DashboardPageMessage
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      // Never record the Join Code itself.
      return ({ joinCode }) =>
        client.facilitator.changeJoinCode({ payload: { joinCode } }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => DashboardPageMessage.SucceededChangeJoinCode(),
            onFailure: (failure) =>
              DashboardPageMessage.FailedChangeJoinCode({ failure })
          })
        )
    })
  )
}

/** A Poll action reports nothing when it succeeds, and why it failed when it doesn't. */
export const reportFailure = Command.match({
  onSuccess: () => Component.noop,
  onFailure: (failure: ActionFailure) =>
    DashboardPageMessage.FailedPollAction({ failure })
})

/** The Commands that disable the Dashboard's controls while they run. */
export const actions: ReadonlyArray<
  Command.Definition<never, unknown, false, unknown>
> = [
  CreatePresentation,
  RenamePresentation,
  DeletePresentation,
  AddMultipleChoicePoll,
  AddWordCloudPoll,
  EditPoll,
  DeletePoll,
  ReorderPolls,
  ClearResponses,
  SetHiddenResults,
  ChangeJoinCode,
  ActivatePoll,
  ClosePoll,
  RevealResults
]

/** Saves the Poll form: edits its Poll, or adds a Poll of its kind. */
export const pollFormCommand = (form: PollForm) =>
  Option.match(form.maybePollId, {
    onSome: (pollId) =>
      EditPoll.make({
        pollId,
        question: form.question,
        options: parseOptions(form.options)
      }),
    onNone: () =>
      form.kind === "wordCloud"
        ? AddWordCloudPoll.make({
          presentationId: form.presentationId,
          question: form.question
        })
        : AddMultipleChoicePoll.make({
          presentationId: form.presentationId,
          question: form.question,
          options: parseOptions(form.options)
        })
  })

/** What a confirmed destructive action runs. */
export const confirmationCommand = Confirmation.match({
  DeletePresentation: ({ presentationId }) =>
    DeletePresentation.make({ presentationId }),
  DeletePoll: ({ pollId }) => DeletePoll.make({ pollId }),
  ClearResponses: ({ pollId }) => ClearResponses.make({ pollId })
})
