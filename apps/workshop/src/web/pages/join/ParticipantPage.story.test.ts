import { ActionFailure, ParticipantView } from "#domain"
import { AppRoute } from "#routes"
import { assert, describe, it } from "@effect/vitest"
import type { ParticipantSnapshot } from "@workshop/domain"
import { Effect, Option } from "effect"
import { Router } from "effect/ui"
import { Story } from "effect/ui/testing"
import {
  favouriteId,
  noId,
  participantSnapshot,
  results,
  words,
  wordsId,
  yesId
} from "../../testing/Samples.ts"
import { JoinWithCode, Respond } from "./commands.ts"
import { JoinAttempt, ParticipantPageMessage } from "./definition.ts"
import { ParticipantPageNoDeps } from "./ParticipantPage.ts"

const withCode = AppRoute.Join({ search: { code: "effect-days" } })
const withoutCode = AppRoute.Join()
const poll = AppRoute.Poll()

const joined = (snapshot = participantSnapshot()) =>
  ParticipantView.Joined({ snapshot })

const wordCloud = participantSnapshot({
  activePoll: {
    id: wordsId,
    kind: "wordCloud",
    question: words.question,
    options: [],
    timer: null
  }
})

const participant = Effect.fnUntraced(
  function*(snapshot: ParticipantSnapshot = participantSnapshot()) {
    const story = yield* Story.make(ParticipantPageNoDeps, {
      route: poll
    })

    return story.loaded("participant", joined(snapshot))
      .loaded(
        "results",
        Option.some(results({ pollId: snapshot.activePoll?.id ?? favouriteId }))
      )
  }
)

describe("ParticipantPage", () => {
  describe("joining", () => {
    it.effect("joins with the code from the URL before reading the Participant, then moves to /poll", () =>
      Effect.gen(function*() {
        const story = yield* Story.make(ParticipantPageNoDeps, {
          route: withCode
        })
        assert.deepStrictEqual(story.model.join, JoinAttempt.Joining())
        story.expectExact(JoinWithCode.make({ joinCode: "effect-days" }))
        assert.isUndefined(story.queryInfo[0]?.args)

        story.resolve(
          JoinWithCode,
          ParticipantPageMessage.SucceededJoinWithCode()
        )
          .expectExact(Router.Replace)
        assert.deepStrictEqual(
          story.pending[0]?.command.args,
          Router.replace(AppRoute, poll).args
        )
        assert.deepStrictEqual(story.model.join, JoinAttempt.Settled())
        assert.deepStrictEqual(story.queryInfo[0]?.args, {})

        story.resolve(Router.Replace, "navigated")
          .loaded("participant", joined())
          .keepPending("results")
      }))

    it.effect("refuses a wrong code and never reads the Participant", () =>
      Effect.gen(function*() {
        const story = yield* Story.make(ParticipantPageNoDeps, {
          route: withCode
        })
        story.resolve(JoinWithCode, ParticipantPageMessage.FailedJoinWithCode())
          .expectNone()
        assert.deepStrictEqual(story.model.join, JoinAttempt.Refused())
        assert.isUndefined(story.queryInfo[0]?.args)
      }))

    it.effect("moves /join without a code on to /poll", () =>
      Effect.gen(function*() {
        const story = yield* Story.make(ParticipantPageNoDeps, {
          route: withoutCode
        })
        story.expectExact(Router.Replace)
        assert.deepStrictEqual(
          story.pending[0]?.command.args,
          Router.replace(AppRoute, poll).args
        )
        assert.deepStrictEqual(story.model.join, JoinAttempt.Settled())
        story.resolve(Router.Replace, "navigated")
          .keepPending("participant")
      }))

    it.effect("on /poll, lets the cookie decide", () =>
      Effect.gen(function*() {
        const story = yield* Story.make(ParticipantPageNoDeps, {
          route: poll
        })
        story.expectNone()
        assert.deepStrictEqual(story.model.join, JoinAttempt.Settled())
        assert.deepStrictEqual(story.queryInfo[0]?.args, {})
        story.loaded("participant", ParticipantView.NotJoined())
        assert.isUndefined(story.queryInfo[1]?.args)
      }))
  })

  describe("answering", () => {
    it.effect("opens the Active Poll's results as soon as the Poll is active", () =>
      Effect.gen(function*() {
        const story = yield* Story.make(ParticipantPageNoDeps, {
          route: poll
        })
        story.loaded("participant", joined()).keepPending("results")
        assert.deepStrictEqual(story.queryInfo[1]?.args, {
          pollId: favouriteId
        })
      }))

    it.effect("sends the option picked", () =>
      Effect.gen(function*() {
        const story = yield* participant()
        story.send(
          ParticipantPageMessage.ToggledOption({
            pollId: favouriteId,
            optionId: yesId
          })
        )
          .expectExact(Respond)
          .check(({ pending }) =>
            assert.deepStrictEqual(pending[0]?.command.args, {
              pollId: favouriteId,
              response: { optionId: yesId }
            })
          )
          .resolve(
            Respond,
            participantSnapshot({
              response: { pollId: favouriteId, optionId: yesId, text: null },
              revision: 6
            })
          )
        assert.deepStrictEqual(story.model.maybeFailure, Option.none())
      }))

    it.effect("sends quick changes of mind in order", () =>
      Effect.gen(function*() {
        const story = yield* participant()
        story.send(
          ParticipantPageMessage.ToggledOption({
            pollId: favouriteId,
            optionId: yesId
          })
        )
          .send(
            ParticipantPageMessage.ToggledOption({
              pollId: favouriteId,
              optionId: noId
            })
          )
        assert.deepStrictEqual(
          story.pending.map((
            pending
          ) => [pending.status, pending.command.args]),
          [
            ["running", { pollId: favouriteId, response: { optionId: yesId } }],
            ["queued", { pollId: favouriteId, response: { optionId: noId } }]
          ]
        )

        story.resolve(
          Respond,
          participantSnapshot({
            response: { pollId: favouriteId, optionId: yesId, text: null }
          })
        )
          .resolve(
            Respond,
            participantSnapshot({
              response: { pollId: favouriteId, optionId: noId, text: null }
            })
          )
          .expectNone()
      }))

    it.effect("goes back to the form with why an answer was refused", () =>
      Effect.gen(function*() {
        const story = yield* participant()
        const refused = ActionFailure.Refused({
          message: "This Poll isn't active anymore."
        })
        story.send(
          ParticipantPageMessage.ToggledOption({
            pollId: favouriteId,
            optionId: yesId
          })
        )
          .fail(Respond, refused)
        assert.deepStrictEqual(story.model.maybeFailure, Option.some(refused))
        assert.deepStrictEqual(
          story.model.maybeEditing,
          Option.some(favouriteId)
        )

        story.send(
          ParticipantPageMessage.ToggledOption({
            pollId: favouriteId,
            optionId: noId
          })
        )
        assert.deepStrictEqual(story.model.maybeFailure, Option.none())
        assert.deepStrictEqual(story.model.maybeEditing, Option.none())
        story.resolve(
          Respond,
          participantSnapshot({
            response: { pollId: favouriteId, optionId: noId, text: null }
          })
        )
      }))

    it.effect("keeps a Word Cloud draft until it's sent", () =>
      Effect.gen(function*() {
        const story = yield* participant(wordCloud)
        story.send(
          ParticipantPageMessage.UpdatedEntry({
            pollId: wordsId,
            text: "typed"
          })
        )
        assert.deepStrictEqual(
          story.model.maybeEntryDraft,
          Option.some({ pollId: wordsId, text: "typed" })
        )

        story.send(
          ParticipantPageMessage.SubmittedEntryForm({
            pollId: wordsId,
            text: "typed"
          })
        )
          .expectExact(Respond)
          .check(({ pending }) =>
            assert.deepStrictEqual(pending[0]?.command.args, {
              pollId: wordsId,
              response: { text: "typed" }
            })
          )
          .fail(
            Respond,
            ActionFailure.InvalidResponse({
              reason: { _tag: "EntryLength", max: 40 }
            })
          )
        assert.deepStrictEqual(
          story.model.maybeEntryDraft,
          Option.some({ pollId: wordsId, text: "typed" })
        )

        story.send(
          ParticipantPageMessage.SubmittedEntryForm({
            pollId: wordsId,
            text: "typed"
          })
        )
          .resolve(Respond, {
            ...wordCloud,
            response: { pollId: wordsId, optionId: null, text: "typed" }
          })
        assert.deepStrictEqual(story.model.maybeEntryDraft, Option.none())
      }))

    it.effect("reopens the form to change an answer", () =>
      Effect.gen(function*() {
        const story = yield* participant(participantSnapshot({
          response: { pollId: favouriteId, optionId: yesId, text: null }
        }))
        story.send(
          ParticipantPageMessage.ClickedChangeAnswer({ pollId: favouriteId })
        ).expectNone()
        assert.deepStrictEqual(
          story.model.maybeEditing,
          Option.some(favouriteId)
        )
      }))
  })
})
