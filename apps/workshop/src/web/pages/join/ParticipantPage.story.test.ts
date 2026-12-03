import { ActionFailure } from "#domain/Action"
import { ParticipantView } from "#domain/ParticipantView"
import { assert, describe, it } from "@effect/vitest"
import type { ParticipantSnapshot } from "@workshop/domain"
import { Effect, Option } from "effect"
import { Router } from "effect/ui"
import { Story } from "effect/ui/testing"
import { AppRoute } from "../../routes.ts"
import {
  favouriteId,
  noId,
  participantSnapshot,
  results,
  words,
  wordsId,
  yesId
} from "../../testing/Samples.ts"
import {
  JoinAttempt,
  JoinWithCode,
  ParticipantPageMessage,
  ParticipantPageNoDeps,
  Respond
} from "./ParticipantPage.ts"

const withCode = AppRoute.Join({ search: { code: "effect-days" } })
const withoutCode = AppRoute.Join()

const joined = (snapshot = participantSnapshot()) =>
  ParticipantView.Joined({ snapshot })

const wordCloud = participantSnapshot({
  activePoll: {
    id: wordsId,
    kind: "wordCloud",
    question: words.question,
    options: []
  }
})

/** A joined Participant with `snapshot` and the Active Poll's results loaded. */
const participant = Effect.fnUntraced(
  function*(snapshot: ParticipantSnapshot = participantSnapshot()) {
    const s = yield* Story.make(ParticipantPageNoDeps, { route: withoutCode })

    return s.loaded("participant", joined(snapshot))
      .loaded(
        "results",
        Option.some(results({ pollId: snapshot.activePoll?.id ?? favouriteId }))
      )
  }
)

describe("ParticipantPage", () => {
  describe("joining", () => {
    it.effect("joins with the code from the URL before reading the Participant, then drops the code", () =>
      Effect.gen(function*() {
        const s = yield* Story.make(ParticipantPageNoDeps, { route: withCode })
        assert.deepStrictEqual(s.model.join, JoinAttempt.Joining())
        s.expectExact(JoinWithCode.make({ joinCode: "effect-days" }))
        assert.isUndefined(s.queryInfo[0]?.args)

        s.resolve(JoinWithCode, ParticipantPageMessage.SucceededJoinWithCode())
          .expectExact(Router.PatchSearch)
        assert.deepStrictEqual(
          s.pending[0]?.command.args,
          Router.patchSearch(AppRoute, withCode, { code: undefined }).args
        )
        assert.deepStrictEqual(s.model.join, JoinAttempt.Settled())
        assert.deepStrictEqual(s.queryInfo[0]?.args, {})

        s.resolve(Router.PatchSearch, "navigated")
          .loaded("participant", joined())
          .keepPending("results")
      }))

    it.effect("refuses a wrong code and never reads the Participant", () =>
      Effect.gen(function*() {
        const s = yield* Story.make(ParticipantPageNoDeps, { route: withCode })
        s.resolve(JoinWithCode, ParticipantPageMessage.FailedJoinWithCode())
          .expectNone()
        assert.deepStrictEqual(s.model.join, JoinAttempt.Refused())
        assert.isUndefined(s.queryInfo[0]?.args)
      }))

    it.effect("without a code, lets the cookie decide", () =>
      Effect.gen(function*() {
        const s = yield* Story.make(ParticipantPageNoDeps, {
          route: withoutCode
        })
        s.expectNone()
        assert.deepStrictEqual(s.model.join, JoinAttempt.Settled())
        assert.deepStrictEqual(s.queryInfo[0]?.args, {})
        s.loaded("participant", ParticipantView.NotJoined())
        // Nothing to answer, so no results.
        assert.isUndefined(s.queryInfo[1]?.args)
      }))
  })

  describe("answering", () => {
    it.effect("opens the Active Poll's results as soon as the Poll is active", () =>
      Effect.gen(function*() {
        const s = yield* Story.make(ParticipantPageNoDeps, {
          route: withoutCode
        })
        s.loaded("participant", joined()).keepPending("results")
        assert.deepStrictEqual(s.queryInfo[1]?.args, { pollId: favouriteId })
      }))

    it.effect("sends the option picked", () =>
      Effect.gen(function*() {
        const s = yield* participant()
        s.send(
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
        assert.deepStrictEqual(s.model.maybeFailure, Option.none())
      }))

    it.effect("sends quick changes of mind in order", () =>
      Effect.gen(function*() {
        const s = yield* participant()
        s.send(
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
          s.pending.map((pending) => [pending.status, pending.command.args]),
          [
            ["running", { pollId: favouriteId, response: { optionId: yesId } }],
            ["queued", { pollId: favouriteId, response: { optionId: noId } }]
          ]
        )

        s.resolve(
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
        const s = yield* participant()
        const refused = ActionFailure.Refused({
          message: "This Poll isn't active anymore."
        })
        s.send(
          ParticipantPageMessage.ToggledOption({
            pollId: favouriteId,
            optionId: yesId
          })
        )
          .fail(Respond, refused)
        assert.deepStrictEqual(s.model.maybeFailure, Option.some(refused))
        assert.deepStrictEqual(s.model.maybeEditing, Option.some(favouriteId))

        // The next answer clears it.
        s.send(
          ParticipantPageMessage.ToggledOption({
            pollId: favouriteId,
            optionId: noId
          })
        )
        assert.deepStrictEqual(s.model.maybeFailure, Option.none())
        assert.deepStrictEqual(s.model.maybeEditing, Option.none())
        s.resolve(
          Respond,
          participantSnapshot({
            response: { pollId: favouriteId, optionId: noId, text: null }
          })
        )
      }))

    it.effect("keeps a Word Cloud draft until it's sent", () =>
      Effect.gen(function*() {
        const s = yield* participant(wordCloud)
        s.send(
          ParticipantPageMessage.UpdatedEntry({
            pollId: wordsId,
            text: "typed"
          })
        )
        assert.deepStrictEqual(
          s.model.maybeEntryDraft,
          Option.some({ pollId: wordsId, text: "typed" })
        )

        s.send(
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
          // Refused: the draft stays, to fix and send again.
          .fail(
            Respond,
            ActionFailure.InvalidResponse({
              reason: { _tag: "EntryLength", max: 40 }
            })
          )
        assert.deepStrictEqual(
          s.model.maybeEntryDraft,
          Option.some({ pollId: wordsId, text: "typed" })
        )

        s.send(
          ParticipantPageMessage.SubmittedEntryForm({
            pollId: wordsId,
            text: "typed"
          })
        )
          .resolve(Respond, {
            ...wordCloud,
            response: { pollId: wordsId, optionId: null, text: "typed" }
          })
        assert.deepStrictEqual(s.model.maybeEntryDraft, Option.none())
      }))

    it.effect("reopens the form to change an answer", () =>
      Effect.gen(function*() {
        const s = yield* participant(participantSnapshot({
          response: { pollId: favouriteId, optionId: yesId, text: null }
        }))
        s.send(
          ParticipantPageMessage.ClickedChangeAnswer({ pollId: favouriteId })
        ).expectNone()
        assert.deepStrictEqual(s.model.maybeEditing, Option.some(favouriteId))
      }))
  })
})
