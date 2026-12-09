import {
  ActivatePoll,
  ClosePoll,
  RevealResults,
  StartTimedPoll
} from "#commands"
import { ActionFailure, Confirmation } from "#domain"
import { AppRoute } from "#routes"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { Component, Router } from "effect/ui"
import { Story } from "effect/ui/testing"
import { issuedWith } from "../../testing/Pending.ts"
import {
  favourite,
  favouriteId,
  presentation,
  presentationId,
  presenter,
  results,
  runningTimer,
  words,
  wordsId
} from "../../testing/Samples.ts"
import {
  AddMultipleChoicePoll,
  AddWordCloudPoll,
  ChangeJoinCode,
  ClearResponses,
  CreatePresentation,
  DeletePoll,
  DeletePresentation,
  EditPoll,
  RenamePresentation,
  ReorderPolls,
  SetHiddenResults
} from "./commands.ts"
import { DashboardPageNoDeps } from "./DashboardPage.ts"
import { DashboardDialog, DashboardPageMessage } from "./definition.ts"

const route = AppRoute.Dashboard()
const offline = ActionFailure.Refused({ message: "You are offline" })

const dashboard = Effect.gen(function*() {
  const story = yield* Story.make(DashboardPageNoDeps, { route })

  return story.loaded("presentations", [presentation])
    .loaded("presenter", Option.some(presenter()))
    .loaded("inspected", Option.some(results({ status: "draft", total: 0 })))
})

describe("DashboardPage", () => {
  describe("Timed Polls", () => {
    it.effect("start with the time limit the Facilitator picked", () =>
      Effect.gen(function*() {
        const story = yield* dashboard
        assert.strictEqual(story.model.timerSeconds, 60)

        story.send(DashboardPageMessage.PickedTimerPreset({ seconds: 120 }))
          .expectNone()
        assert.strictEqual(story.model.timerSeconds, 120)

        story.send(
          DashboardPageMessage.ClickedStartTimer({
            pollId: favouriteId,
            seconds: 120
          })
        )
          .expectExact(StartTimedPoll)
          .check(issuedWith({ pollId: favouriteId, seconds: 120 }))
          .resolve(StartTimedPoll, Component.noop)
        assert.deepStrictEqual(story.model.maybeFailure, Option.none())
      }))

    it.effect("follow the clock only while a timer runs", () =>
      Effect.gen(function*() {
        const story = yield* dashboard
        assert.deepStrictEqual(story.subscriptions, [])

        const timed = results({ timer: runningTimer })
        story.loaded("presenter", Option.some(presenter({ activePoll: timed })))
          .loaded("inspected", Option.some(timed))
        assert.deepStrictEqual(story.subscriptions, ["clock"])
        story.subscription(
          "clock",
          DashboardPageMessage.TickedClock({ now: 13_000 })
        )
        assert.deepStrictEqual(story.model.maybeNow, Option.some(13_000))

        story.loaded(
          "presenter",
          Option.some(presenter({ activePoll: null }))
        )
        assert.deepStrictEqual(story.subscriptions, [])
      }))
  })

  describe("queries", () => {
    it.effect("follow the showing Presentation and the Poll the Facilitator picks", () =>
      Effect.gen(function*() {
        const story = yield* dashboard
        assert.deepStrictEqual(
          story.queryInfo.map(({ args, name }) => [name, args]),
          [
            ["presentations", {}],
            ["presenter", { presentationId }],
            ["inspected", { pollId: favouriteId }]
          ]
        )

        story.send(DashboardPageMessage.ClickedPoll({ pollId: wordsId }))
          .keepPending("inspected")
        assert.deepStrictEqual(story.queryInfo[2]?.args, { pollId: wordsId })
      }))

    it.effect("inspect the Active Poll before the first", () =>
      Effect.gen(function*() {
        const story = yield* Story.make(DashboardPageNoDeps, { route })
        story.loaded("presentations", [presentation])
          .loaded(
            "presenter",
            Option.some(
              presenter({
                activePoll: results({ pollId: wordsId, kind: "wordCloud" })
              })
            )
          )
          .keepPending("inspected")
        assert.deepStrictEqual(story.queryInfo[2]?.args, { pollId: wordsId })
      }))
  })

  describe("?new", () => {
    it.effect("opens the New Presentation dialog once and drops the flag from the URL", () =>
      Effect.gen(function*() {
        const newRoute = AppRoute.Dashboard({ search: { new: true } })
        const story = yield* Story.make(DashboardPageNoDeps, {
          route: newRoute
        })
        assert.deepStrictEqual(
          story.model.maybeDialog,
          Option.some(DashboardDialog.NewPresentation({ title: "" }))
        )
        story.loaded("presentations", [])
          .expectExact(Router.PatchSearch)
        assert.deepStrictEqual(
          story.pending[0]?.command.args,
          Router.patchSearch(AppRoute, newRoute, { new: undefined }).args
        )
        story.resolve(Router.PatchSearch, "navigated")
      }))

    it.effect("leaves the dialog closed without it", () =>
      Effect.gen(function*() {
        const story = yield* Story.make(DashboardPageNoDeps, { route })
        story.loaded("presentations", []).expectNone()
        assert.deepStrictEqual(story.model.maybeDialog, Option.none())
      }))
  })

  describe("New Presentation", () => {
    it.effect("creates the Presentation and closes the dialog", () =>
      Effect.gen(function*() {
        const story = yield* dashboard
        story.send(DashboardPageMessage.ClickedNewPresentation())
          .send(
            DashboardPageMessage.UpdatedNewTitle({ title: "Lightning talks" })
          )
          .send(DashboardPageMessage.SubmittedDialogForm())
          .expectExact(CreatePresentation.make({ title: "Lightning talks" }))
        assert.isTrue(Option.isSome(story.model.maybeDialog))

        story.resolve(
          CreatePresentation,
          DashboardPageMessage.SucceededCreatePresentation()
        )
        assert.deepStrictEqual(story.model.maybeDialog, Option.none())
      }))

    it.effect("keeps the dialog open with the failure, which closing it dismisses", () =>
      Effect.gen(function*() {
        const story = yield* dashboard
        story.send(DashboardPageMessage.ClickedNewPresentation())
          .send(DashboardPageMessage.SubmittedDialogForm())
          .resolve(
            CreatePresentation,
            DashboardPageMessage.FailedCreatePresentation({ failure: offline })
          )
        assert.deepStrictEqual(story.model.maybeFailure, Option.some(offline))
        assert.isTrue(Option.isSome(story.model.maybeDialog))

        story.send(DashboardPageMessage.RequestedCloseDialog())
        assert.deepStrictEqual(story.model.maybeFailure, Option.none())
        assert.deepStrictEqual(story.model.maybeDialog, Option.none())
      }))
  })

  describe("Poll form", () => {
    it.effect("adds a Multiple Choice Poll with one option per non-blank line", () =>
      Effect.gen(function*() {
        const story = yield* dashboard
        story.send(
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
        assert.deepStrictEqual(story.model.maybeDialog, Option.none())
      }))

    it.effect("adds a Word Cloud Poll once its kind is picked, without options", () =>
      Effect.gen(function*() {
        const story = yield* dashboard
        story.send(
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
        assert.isTrue(
          Option.exists(story.model.maybeDialog, DashboardDialog.is("PollForm"))
        )
        assert.isTrue(Option.isSome(story.model.maybeFailure))
      }))

    it.effect("edits a Poll, its options locked while it has Responses", () =>
      Effect.gen(function*() {
        const story = yield* dashboard
        story.send(DashboardPageMessage.ClickedEditPoll({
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
          story.model.maybeDialog,
          Option.some(DashboardDialog.PollForm({
            presentationId,
            maybePollId: Option.some(favouriteId),
            kind: "multipleChoice",
            question: favourite.question,
            options: "Yes\nNo",
            optionsLocked: true
          }))
        )

        story.send(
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
        assert.deepStrictEqual(story.model.maybeDialog, Option.none())
      }))

    it.effect("leaves a Word Cloud Poll's options unlocked", () =>
      Effect.gen(function*() {
        const story = yield* dashboard
        story.send(DashboardPageMessage.ClickedEditPoll({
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
            story.model.maybeDialog,
            (dialog) =>
              DashboardDialog.is("PollForm")(dialog) && !dialog.optionsLocked
          )
        )
      }))
  })

  describe("confirmations", () => {
    it.effect("run the destructive action only once confirmed", () =>
      Effect.gen(function*() {
        const story = yield* dashboard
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
          story.send(DashboardPageMessage.ClickedDestructive({ confirmation }))
            .expectNone()
          assert.deepStrictEqual(
            story.model.maybeDialog,
            Option.some(DashboardDialog.Confirm({ confirmation }))
          )
          story.send(DashboardPageMessage.SubmittedDialogForm())
            .expectExact(command)
            .resolve(command, succeeded)
          assert.deepStrictEqual(story.model.maybeDialog, Option.none())
        }
      }))

    it.effect("cancelled, run nothing", () =>
      Effect.gen(function*() {
        const story = yield* dashboard
        story.send(DashboardPageMessage.ClickedDestructive({
          confirmation: Confirmation.DeletePoll({
            pollId: favouriteId,
            question: favourite.question,
            responseCount: 0
          })
        }))
          .send(DashboardPageMessage.RequestedCloseDialog())
          .expectNone()
        assert.deepStrictEqual(story.model.maybeDialog, Option.none())
      }))
  })

  describe("Join Code", () => {
    it.effect("changes it from its dialog, starting from the current code", () =>
      Effect.gen(function*() {
        const story = yield* dashboard
        story.send(
          DashboardPageMessage.ClickedChangeJoinCode({
            joinCode: "effect-days"
          })
        )
        assert.deepStrictEqual(
          story.model.maybeDialog,
          Option.some(DashboardDialog.JoinCode({ joinCode: "effect-days" }))
        )

        story.send(
          DashboardPageMessage.UpdatedJoinCode({ joinCode: "effect-days-2" })
        )
          .send(DashboardPageMessage.SubmittedDialogForm())
          .expectExact(ChangeJoinCode.make({ joinCode: "effect-days-2" }))
          .resolve(
            ChangeJoinCode,
            DashboardPageMessage.SucceededChangeJoinCode()
          )
        assert.deepStrictEqual(story.model.maybeDialog, Option.none())
      }))
  })

  describe("Poll actions", () => {
    it.effect("run on the Poll, reporting nothing when they succeed", () =>
      Effect.gen(function*() {
        const story = yield* dashboard
        story.send(
          DashboardPageMessage.ClickedActivatePoll({ pollId: favouriteId })
        )
          .expectExact(ActivatePoll)
          .check(issuedWith({ pollId: favouriteId }))
          .resolve(ActivatePoll, { ...favourite, status: "active" })
          .send(DashboardPageMessage.ClickedClosePoll({ pollId: favouriteId }))
          .expectExact(ClosePoll)
          .check(issuedWith({ pollId: favouriteId }))
          .resolve(ClosePoll, { ...favourite, status: "closed" })
          .send(
            DashboardPageMessage.ToggledHiddenResultsSwitch({
              pollId: favouriteId,
              hiddenResults: true
            })
          )
          .expectExact(SetHiddenResults)
          .check(issuedWith({ pollId: favouriteId, hiddenResults: true }))
          .resolve(SetHiddenResults, Component.noop)
          .send(
            DashboardPageMessage.ClickedRevealResults({ pollId: favouriteId })
          )
          .expectExact(RevealResults)
          .check(issuedWith({ pollId: favouriteId }))
          .resolve(RevealResults, {
            ...favourite,
            resultsVisibility: "revealed"
          })
          .send(
            DashboardPageMessage.ClickedMovePoll({
              presentationId,
              pollIds: [wordsId, favouriteId]
            })
          )
          .expectExact(ReorderPolls)
          .check(issuedWith({
            presentationId,
            pollIds: [wordsId, favouriteId]
          }))
          .resolve(ReorderPolls, Component.noop)
        assert.deepStrictEqual(story.model.maybeFailure, Option.none())
      }))

    it.effect("show why one failed until it's dismissed or the next starts", () =>
      Effect.gen(function*() {
        const story = yield* dashboard
        const cases = [
          [
            DashboardPageMessage.ClickedActivatePoll({ pollId: favouriteId }),
            ActivatePoll
          ],
          [
            DashboardPageMessage.ClickedClosePoll({ pollId: favouriteId }),
            ClosePoll
          ],
          [
            DashboardPageMessage.ToggledHiddenResultsSwitch({
              pollId: favouriteId,
              hiddenResults: false
            }),
            SetHiddenResults
          ],
          [
            DashboardPageMessage.ClickedRevealResults({ pollId: favouriteId }),
            RevealResults
          ],
          [
            DashboardPageMessage.ClickedMovePoll({
              presentationId,
              pollIds: [wordsId, favouriteId]
            }),
            ReorderPolls
          ]
        ] as const
        for (const [clicked, command] of cases) {
          story.send(clicked)
          assert.deepStrictEqual(story.model.maybeFailure, Option.none())
          story.fail(command, offline)
          assert.deepStrictEqual(story.model.maybeFailure, Option.some(offline))
        }

        story.send(DashboardPageMessage.ClickedDismissError())
        assert.deepStrictEqual(story.model.maybeFailure, Option.none())
      }))

    // Explores every ordering, so it is CPU-bound: allow for a loaded machine.
    it(
      "show a failure only once an action reports one, whatever order the clicks and results come in",
      () => {
        const { states } = Story.explore(DashboardPageNoDeps, { route }, {
          messages: [
            DashboardPageMessage.ClickedActivatePoll({ pollId: favouriteId }),
            DashboardPageMessage.ClickedClosePoll({ pollId: favouriteId }),
            DashboardPageMessage.ClickedRevealResults({ pollId: favouriteId }),
            DashboardPageMessage.ClickedDismissError()
          ],
          commands: [
            [ActivatePoll, { success: [favourite], error: [offline] }],
            [ClosePoll, { success: [favourite], error: [offline] }],
            [RevealResults, { success: [favourite], error: [offline] }]
          ],
          transition: ({ after, before, message }) =>
            DashboardPageMessage.is("FailedPollAction")(message) ||
            Option.isNone(after.maybeFailure) ||
            Option.isSome(before.maybeFailure),
          depth: 5
        })
        assert.isAbove(states, 1)
      },
      30_000
    )
  })

  describe("rename", () => {
    it.effect("renames the Presentation in place", () =>
      Effect.gen(function*() {
        const story = yield* dashboard
        story.send(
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
        assert.deepStrictEqual(story.model.maybeRenaming, Option.none())
        assert.deepStrictEqual(story.model.maybeFailure, Option.none())
      }))

    it.effect("keeps the title being typed when the rename fails, and cancelling drops both", () =>
      Effect.gen(function*() {
        const story = yield* dashboard
        story.send(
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
          story.model.maybeRenaming,
          Option.some({ presentationId, title: "" })
        )
        assert.deepStrictEqual(story.model.maybeFailure, Option.some(offline))

        story.send(DashboardPageMessage.RequestedCloseRename())
        assert.deepStrictEqual(story.model.maybeRenaming, Option.none())
        assert.deepStrictEqual(story.model.maybeFailure, Option.none())
      }))

    it.effect("closes when a dialog opens", () =>
      Effect.gen(function*() {
        const story = yield* dashboard
        story.send(
          DashboardPageMessage.ClickedRename({
            presentationId,
            title: presentation.title
          })
        )
          .send(DashboardPageMessage.ClickedNewPresentation())
        assert.deepStrictEqual(story.model.maybeRenaming, Option.none())
      }))
  })
})
