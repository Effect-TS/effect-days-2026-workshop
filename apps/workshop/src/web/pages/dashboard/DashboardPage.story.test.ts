import { Action, ActionFailure } from "#domain/Action"
import { Confirmation } from "#domain/Presentations"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { Router } from "effect/ui"
import { Story } from "effect/ui/testing"
import { AppRoute } from "../../routes.ts"
import {
  favourite,
  favouriteId,
  presentation,
  presentationId,
  presenter,
  results,
  words,
  wordsId
} from "../../testing/Samples.ts"
import {
  ActivatePoll,
  AddMultipleChoicePoll,
  AddWordCloudPoll,
  ChangeJoinCode,
  ClearResponses,
  ClosePoll,
  CreatePresentation,
  DashboardDialog,
  DashboardPageMessage,
  DashboardPageNoDeps,
  DeletePoll,
  DeletePresentation,
  EditPoll,
  RenamePresentation,
  ReorderPolls,
  RevealResults,
  SetHiddenResults
} from "./DashboardPage.ts"

const route = AppRoute.Dashboard()
const offline = ActionFailure.Refused({ message: "You are offline" })

/** The Dashboard once its queries have loaded, inspecting the first Poll. */
const dashboard = Effect.gen(function*() {
  const s = yield* Story.make(DashboardPageNoDeps, { route })

  return s.loaded("presentations", [presentation])
    .loaded("presenter", Option.some(presenter()))
    .loaded("inspected", Option.some(results({ status: "draft", total: 0 })))
})

describe("DashboardPage", () => {
  describe("queries", () => {
    it.effect("follow the showing Presentation and the Poll the Facilitator picks", () =>
      Effect.gen(function*() {
        const s = yield* dashboard
        assert.deepStrictEqual(
          s.queryInfo.map(({ args, name }) => [name, args]),
          [
            ["presentations", {}],
            ["presenter", { presentationId }],
            ["inspected", { pollId: favouriteId }]
          ]
        )

        s.send(DashboardPageMessage.ClickedPoll({ pollId: wordsId }))
          .keepPending("inspected")
        assert.deepStrictEqual(s.queryInfo[2]?.args, { pollId: wordsId })
      }))

    it.effect("inspect the Active Poll before the first", () =>
      Effect.gen(function*() {
        const s = yield* Story.make(DashboardPageNoDeps, { route })
        s.loaded("presentations", [presentation])
          .loaded(
            "presenter",
            Option.some(
              presenter({
                activePoll: results({ pollId: wordsId, kind: "wordCloud" })
              })
            )
          )
          .keepPending("inspected")
        assert.deepStrictEqual(s.queryInfo[2]?.args, { pollId: wordsId })
      }))
  })

  describe("?new", () => {
    it.effect("opens the New Presentation dialog once and drops the flag from the URL", () =>
      Effect.gen(function*() {
        const newRoute = AppRoute.Dashboard({ search: { new: true } })
        const s = yield* Story.make(DashboardPageNoDeps, { route: newRoute })
        assert.deepStrictEqual(
          s.model.maybeDialog,
          Option.some(DashboardDialog.NewPresentation({ title: "" }))
        )
        s.loaded("presentations", [])
          .expectExact(Router.PatchSearch)
        assert.deepStrictEqual(
          s.pending[0]?.command.args,
          Router.patchSearch(AppRoute, newRoute, { new: undefined }).args
        )
        s.resolve(Router.PatchSearch, "navigated")
      }))

    it.effect("leaves the dialog closed without it", () =>
      Effect.gen(function*() {
        const s = yield* Story.make(DashboardPageNoDeps, { route })
        s.loaded("presentations", []).expectNone()
        assert.deepStrictEqual(s.model.maybeDialog, Option.none())
      }))
  })

  describe("New Presentation", () => {
    it.effect("creates the Presentation and closes the dialog", () =>
      Effect.gen(function*() {
        const s = yield* dashboard
        s.send(DashboardPageMessage.ClickedNewPresentation())
          .send(
            DashboardPageMessage.UpdatedNewTitle({ title: "Lightning talks" })
          )
          .send(DashboardPageMessage.SubmittedDialogForm())
          .expectExact(CreatePresentation.make({ title: "Lightning talks" }))
        assert.deepStrictEqual(s.model.action, Action.Running())

        s.resolve(
          CreatePresentation,
          DashboardPageMessage.SucceededCreatePresentation()
        )
        assert.deepStrictEqual(s.model.action, Action.Idle())
        assert.deepStrictEqual(s.model.maybeDialog, Option.none())
      }))

    it.effect("keeps the dialog open with the failure, which closing it dismisses", () =>
      Effect.gen(function*() {
        const s = yield* dashboard
        s.send(DashboardPageMessage.ClickedNewPresentation())
          .send(DashboardPageMessage.SubmittedDialogForm())
          .resolve(
            CreatePresentation,
            DashboardPageMessage.FailedCreatePresentation({ failure: offline })
          )
        assert.deepStrictEqual(
          s.model.action,
          Action.Failed({ failure: offline })
        )
        assert.isTrue(Option.isSome(s.model.maybeDialog))

        s.send(DashboardPageMessage.RequestedCloseDialog())
        assert.deepStrictEqual(s.model.action, Action.Idle())
        assert.deepStrictEqual(s.model.maybeDialog, Option.none())
      }))
  })

  describe("Poll form", () => {
    it.effect("adds a Multiple Choice Poll with one option per non-blank line", () =>
      Effect.gen(function*() {
        const s = yield* dashboard
        s.send(
          DashboardPageMessage.ClickedAddPoll({
            presentationId,
            kind: "multipleChoice"
          })
        )
          .send(
            DashboardPageMessage.UpdatedPollQuestion({
              question: "Tabs or spaces?"
            })
          )
          .send(
            DashboardPageMessage.UpdatedPollOptions({
              options: "Tabs\n\n  \nSpaces\n"
            })
          )
          .send(DashboardPageMessage.SubmittedDialogForm())
          .expectExact(
            AddMultipleChoicePoll.make({
              presentationId,
              question: "Tabs or spaces?",
              options: ["Tabs", "Spaces"]
            })
          )
          .resolve(
            AddMultipleChoicePoll,
            DashboardPageMessage.SucceededAddMultipleChoicePoll()
          )
        assert.deepStrictEqual(s.model.maybeDialog, Option.none())
      }))

    it.effect("adds a Word Cloud Poll once its kind is picked, without options", () =>
      Effect.gen(function*() {
        const s = yield* dashboard
        s.send(
          DashboardPageMessage.ClickedAddPoll({
            presentationId,
            kind: "multipleChoice"
          })
        )
          .send(DashboardPageMessage.UpdatedPollOptions({ options: "A\nB" }))
          .send(DashboardPageMessage.PickedPollKind({ kind: "wordCloud" }))
          .send(
            DashboardPageMessage.UpdatedPollQuestion({ question: "One word?" })
          )
          .send(DashboardPageMessage.SubmittedDialogForm())
          .expectExact(
            AddWordCloudPoll.make({ presentationId, question: "One word?" })
          )
          .resolve(
            AddWordCloudPoll,
            DashboardPageMessage.FailedAddWordCloudPoll({
              failure: ActionFailure.InvalidPoll({
                reason: { _tag: "QuestionLength", max: 200 }
              })
            })
          )
        // A refused Poll keeps the form open, with what was typed.
        assert.isTrue(
          Option.exists(s.model.maybeDialog, DashboardDialog.is("PollForm"))
        )
        assert.isTrue(Action.is("Failed")(s.model.action))
      }))

    it.effect("edits a Poll, its options locked while it has Responses", () =>
      Effect.gen(function*() {
        const s = yield* dashboard
        s.send(DashboardPageMessage.ClickedEditPoll({
          poll: {
            id: favouriteId,
            presentationId,
            kind: "multipleChoice",
            question: favourite.question,
            options: "Yes\nNo",
            responseCount: 2
          }
        }))
        assert.deepStrictEqual(
          s.model.maybeDialog,
          Option.some(DashboardDialog.PollForm({
            presentationId,
            maybePollId: Option.some(favouriteId),
            kind: "multipleChoice",
            question: favourite.question,
            options: "Yes\nNo",
            optionsLocked: true
          }))
        )

        s.send(
          DashboardPageMessage.UpdatedPollQuestion({
            question: "Do you use Effect?"
          })
        )
          .send(DashboardPageMessage.SubmittedDialogForm())
          .expectExact(
            EditPoll.make({
              pollId: favouriteId,
              question: "Do you use Effect?",
              options: ["Yes", "No"]
            })
          )
          .resolve(EditPoll, DashboardPageMessage.SucceededEditPoll())
        assert.deepStrictEqual(s.model.maybeDialog, Option.none())
      }))

    it.effect("leaves a Word Cloud Poll's options unlocked", () =>
      Effect.gen(function*() {
        const s = yield* dashboard
        s.send(DashboardPageMessage.ClickedEditPoll({
          poll: {
            id: wordsId,
            presentationId,
            kind: "wordCloud",
            question: words.question,
            options: "",
            responseCount: 5
          }
        }))
        assert.isTrue(
          Option.exists(
            s.model.maybeDialog,
            (dialog) =>
              DashboardDialog.is("PollForm")(dialog) && !dialog.optionsLocked
          )
        )
      }))
  })

  describe("confirmations", () => {
    it.effect("run the destructive action only once confirmed", () =>
      Effect.gen(function*() {
        const s = yield* dashboard
        const cases = [
          [
            Confirmation.DeletePresentation({
              presentationId,
              title: presentation.title
            }),
            DeletePresentation.make({ presentationId }),
            DashboardPageMessage.SucceededDeletePresentation()
          ],
          [
            Confirmation.DeletePoll({
              pollId: favouriteId,
              question: favourite.question,
              responseCount: 0
            }),
            DeletePoll.make({ pollId: favouriteId }),
            DashboardPageMessage.SucceededDeletePoll()
          ],
          [
            Confirmation.ClearResponses({
              pollId: favouriteId,
              question: favourite.question,
              responseCount: 2
            }),
            ClearResponses.make({ pollId: favouriteId }),
            DashboardPageMessage.SucceededClearResponses()
          ]
        ] as const
        for (const [confirmation, command, succeeded] of cases) {
          s.send(DashboardPageMessage.ClickedDestructive({ confirmation }))
            .expectNone()
          assert.deepStrictEqual(
            s.model.maybeDialog,
            Option.some(DashboardDialog.Confirm({ confirmation }))
          )
          s.send(DashboardPageMessage.SubmittedDialogForm())
            .expectExact(command)
            .resolve(command, succeeded)
          assert.deepStrictEqual(s.model.maybeDialog, Option.none())
          assert.deepStrictEqual(s.model.action, Action.Idle())
        }
      }))

    it.effect("cancelled, run nothing", () =>
      Effect.gen(function*() {
        const s = yield* dashboard
        s.send(DashboardPageMessage.ClickedDestructive({
          confirmation: Confirmation.DeletePoll({
            pollId: favouriteId,
            question: favourite.question,
            responseCount: 0
          })
        }))
          .send(DashboardPageMessage.RequestedCloseDialog())
          .expectNone()
        assert.deepStrictEqual(s.model.maybeDialog, Option.none())
      }))
  })

  describe("Join Code", () => {
    it.effect("changes it from its dialog, starting from the current code", () =>
      Effect.gen(function*() {
        const s = yield* dashboard
        s.send(
          DashboardPageMessage.ClickedChangeJoinCode({
            joinCode: "effect-days"
          })
        )
        assert.deepStrictEqual(
          s.model.maybeDialog,
          Option.some(DashboardDialog.JoinCode({ joinCode: "effect-days" }))
        )

        s.send(
          DashboardPageMessage.UpdatedJoinCode({ joinCode: "effect-days-2" })
        )
          .send(DashboardPageMessage.SubmittedDialogForm())
          .expectExact(ChangeJoinCode.make({ joinCode: "effect-days-2" }))
          .resolve(
            ChangeJoinCode,
            DashboardPageMessage.SucceededChangeJoinCode()
          )
        assert.deepStrictEqual(s.model.maybeDialog, Option.none())
      }))
  })

  describe("Poll actions", () => {
    it.effect("disable the controls until they succeed", () =>
      Effect.gen(function*() {
        const s = yield* dashboard
        const cases = [
          [
            DashboardPageMessage.ClickedActivatePoll({ pollId: favouriteId }),
            ActivatePoll.make({ pollId: favouriteId }),
            DashboardPageMessage.SucceededActivatePoll()
          ],
          [
            DashboardPageMessage.ClickedClosePoll({ pollId: favouriteId }),
            ClosePoll.make({ pollId: favouriteId }),
            DashboardPageMessage.SucceededClosePoll()
          ],
          [
            DashboardPageMessage.ToggledHiddenResultsSwitch({
              pollId: favouriteId,
              hiddenResults: true
            }),
            SetHiddenResults.make({ pollId: favouriteId, hiddenResults: true }),
            DashboardPageMessage.SucceededSetHiddenResults()
          ],
          [
            DashboardPageMessage.ClickedRevealResults({ pollId: favouriteId }),
            RevealResults.make({ pollId: favouriteId }),
            DashboardPageMessage.SucceededRevealResults()
          ],
          [
            DashboardPageMessage.ClickedMovePoll({
              presentationId,
              pollIds: [wordsId, favouriteId]
            }),
            ReorderPolls.make({
              presentationId,
              pollIds: [wordsId, favouriteId]
            }),
            DashboardPageMessage.SucceededReorderPolls()
          ]
        ] as const
        for (const [clicked, command, succeeded] of cases) {
          s.send(clicked).expectExact(command)
          assert.deepStrictEqual(s.model.action, Action.Running())
          s.resolve(command, succeeded)
          assert.deepStrictEqual(s.model.action, Action.Idle())
        }
      }))

    it.effect("show why one failed until it's dismissed or the next starts", () =>
      Effect.gen(function*() {
        const s = yield* dashboard
        const cases = [
          [
            DashboardPageMessage.ClickedActivatePoll({ pollId: favouriteId }),
            ActivatePoll,
            DashboardPageMessage.FailedActivatePoll({ failure: offline })
          ],
          [
            DashboardPageMessage.ClickedClosePoll({ pollId: favouriteId }),
            ClosePoll,
            DashboardPageMessage.FailedClosePoll({ failure: offline })
          ],
          [
            DashboardPageMessage.ToggledHiddenResultsSwitch({
              pollId: favouriteId,
              hiddenResults: false
            }),
            SetHiddenResults,
            DashboardPageMessage.FailedSetHiddenResults({ failure: offline })
          ],
          [
            DashboardPageMessage.ClickedRevealResults({ pollId: favouriteId }),
            RevealResults,
            DashboardPageMessage.FailedRevealResults({ failure: offline })
          ],
          [
            DashboardPageMessage.ClickedMovePoll({
              presentationId,
              pollIds: [wordsId, favouriteId]
            }),
            ReorderPolls,
            DashboardPageMessage.FailedReorderPolls({ failure: offline })
          ]
        ] as const
        for (const [clicked, command, failed] of cases) {
          s.send(clicked)
          // The next action clears the last failure while it runs.
          assert.deepStrictEqual(s.model.action, Action.Running())
          s.resolve(command, failed)
          assert.deepStrictEqual(
            s.model.action,
            Action.Failed({ failure: offline })
          )
        }

        s.send(DashboardPageMessage.ClickedDismissError())
        assert.deepStrictEqual(s.model.action, Action.Idle())
      }))

    it("always settle, whatever order the clicks and results come in", () => {
      const { states } = Story.explore(DashboardPageNoDeps, { route }, {
        messages: [
          DashboardPageMessage.ClickedActivatePoll({ pollId: favouriteId }),
          DashboardPageMessage.ClickedClosePoll({ pollId: favouriteId }),
          DashboardPageMessage.ClickedRevealResults({ pollId: favouriteId }),
          DashboardPageMessage.ClickedDismissError()
        ],
        commands: [
          [ActivatePoll, {
            success: [
              DashboardPageMessage.SucceededActivatePoll(),
              DashboardPageMessage.FailedActivatePoll({ failure: offline })
            ]
          }],
          [ClosePoll, {
            success: [
              DashboardPageMessage.SucceededClosePoll(),
              DashboardPageMessage.FailedClosePoll({ failure: offline })
            ]
          }],
          [RevealResults, {
            success: [
              DashboardPageMessage.SucceededRevealResults(),
              DashboardPageMessage.FailedRevealResults({ failure: offline })
            ]
          }]
        ],
        // Once nothing is pending, the controls are back.
        invariant: (story) =>
          story.pending.length > 0 || !Action.is("Running")(story.model.action),
        depth: 5
      })
      assert.isAbove(states, 1)
    })
  })

  describe("rename", () => {
    it.effect("renames the Presentation in place", () =>
      Effect.gen(function*() {
        const s = yield* dashboard
        s.send(
          DashboardPageMessage.ClickedRename({
            presentationId,
            title: presentation.title
          })
        )
          .send(
            DashboardPageMessage.UpdatedRenameTitle({
              title: "Effect Days 2026: Workshop"
            })
          )
          .send(DashboardPageMessage.SubmittedRenameForm())
          .expectExact(
            RenamePresentation.make({
              presentationId,
              title: "Effect Days 2026: Workshop"
            })
          )
          .resolve(
            RenamePresentation,
            DashboardPageMessage.SucceededRenamePresentation()
          )
        assert.deepStrictEqual(s.model.maybeRenaming, Option.none())
        assert.deepStrictEqual(s.model.action, Action.Idle())
      }))

    it.effect("keeps the title being typed when the rename fails, and cancelling drops both", () =>
      Effect.gen(function*() {
        const s = yield* dashboard
        s.send(
          DashboardPageMessage.ClickedRename({
            presentationId,
            title: presentation.title
          })
        )
          .send(DashboardPageMessage.UpdatedRenameTitle({ title: "" }))
          .send(DashboardPageMessage.SubmittedRenameForm())
          .resolve(
            RenamePresentation,
            DashboardPageMessage.FailedRenamePresentation({ failure: offline })
          )
        assert.deepStrictEqual(
          s.model.maybeRenaming,
          Option.some({ presentationId, title: "" })
        )
        assert.deepStrictEqual(
          s.model.action,
          Action.Failed({ failure: offline })
        )

        s.send(DashboardPageMessage.RequestedCloseRename())
        assert.deepStrictEqual(s.model.maybeRenaming, Option.none())
        assert.deepStrictEqual(s.model.action, Action.Idle())
      }))

    it.effect("closes when a dialog opens", () =>
      Effect.gen(function*() {
        const s = yield* dashboard
        s.send(
          DashboardPageMessage.ClickedRename({
            presentationId,
            title: presentation.title
          })
        )
          .send(DashboardPageMessage.ClickedNewPresentation())
        assert.deepStrictEqual(s.model.maybeRenaming, Option.none())
      }))
  })
})
