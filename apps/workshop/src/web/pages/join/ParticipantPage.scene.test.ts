import { ActionFailure } from "#domain/Action"
import { ParticipantView } from "#domain/ParticipantView"
import { assert, describe, it } from "@effect/vitest"
import type { ParticipantSnapshot } from "@workshop/domain"
import { Effect, Option } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Form, FormEvents } from "effect/ui/kit"
import { Locator } from "effect/ui/testing"
import { AppRoute } from "../../routes.ts"
import {
  favourite,
  favouriteId,
  participantSnapshot,
  results,
  words,
  wordsId,
  yesId
} from "../../testing/Samples.ts"
import {
  JoinWithCode,
  ParticipantPageMessage,
  ParticipantPageNoDeps,
  Respond
} from "./ParticipantPage.ts"

const route = AppRoute.Join()
const submitted = FormEvents.Submitted({ fields: {}, entries: [] })

const option = (name: string) => HtmlLocator.role("button", { name })
const notice = (text: string) => Locator.text(text)

const participant = Effect.fnUntraced(
  function*(snapshot: ParticipantSnapshot = participantSnapshot()) {
    const s = yield* HtmlScene.make(ParticipantPageNoDeps, { route })

    return s.loaded("participant", ParticipantView.Joined({ snapshot }))
  }
)

describe("ParticipantPage", () => {
  it.effect("says the link isn't valid when the Join Code is wrong", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ParticipantPageNoDeps, {
        route: AppRoute.Join({ search: { code: "nope" } })
      })
      s.resolve(JoinWithCode, ParticipantPageMessage.FailedJoinWithCode())
        .expect(HtmlLocator.role("heading", { name: "Can't join" })).toExist()
        .expect(
          notice("This link isn't valid. Scan the QR code on the screen again.")
        ).toExist()
    }))

  it.effect("asks to scan again once the Join Code changes", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(ParticipantPageNoDeps, { route })
      s.loaded("participant", ParticipantView.SignedOut())
        .expect(
          notice(
            "The Join Code has changed. Scan the QR code on the screen again."
          )
        ).toExist()
    }))

  it.effect("waits for the next Poll", () =>
    Effect.gen(function*() {
      const s = yield* participant(participantSnapshot({ activePoll: null }))
      s.expect(HtmlLocator.role("heading", { name: "You're in" })).toExist()
    }))

  it.effect("shows an answer at once, then the Poll's results", () =>
    Effect.gen(function*() {
      const answered = participantSnapshot({
        response: { pollId: favouriteId, optionId: yesId, text: null }
      })
      const s = yield* participant()
      s.loaded("results", Option.some(results()))
        .expect(HtmlLocator.role("heading", { name: favourite.question }))
        .toExist()
        .expect(notice("Tap an option to answer.")).toExist()
        .click(option("Yes"))
        .expectExact(Respond)
        .check(({ pending }) =>
          assert.deepStrictEqual(pending[0]?.command.args, {
            pollId: favouriteId,
            response: { optionId: yesId }
          })
        )
        // A Scene doesn't run Respond's optimistic patch: the test writes what it
        // patches in (the patch itself runs in ParticipantPage.play.test.ts).
        .loaded("participant", ParticipantView.Joined({ snapshot: answered }), {
          patched: true
        })
        .expect(notice("Your answer: Yes")).toExist()
        .expect(HtmlLocator.role("button", { name: "Change answer" })).toExist()
        .resolve(Respond, { ...answered, revision: 6 })
        .expect(notice("Your answer: Yes")).toExist()
    }))

  it.effect("goes back to the form with why an answer was refused", () =>
    Effect.gen(function*() {
      const s = yield* participant()
      s.loaded("results", Option.some(results()))
        .click(option("No"))
        .fail(
          Respond,
          ActionFailure.Refused({ message: "This Poll isn't active anymore." })
        )
        .expect(notice("This Poll isn't active anymore.")).toExist()
        .expect(notice("Tap an option to answer.")).toExist()
        .expect(option("No")).toHaveAttribute("aria-pressed", "false")
    }))

  it.effect("changes an answer from the results", () =>
    Effect.gen(function*() {
      const s = yield* participant(participantSnapshot({
        response: {
          pollId: favouriteId,
          optionId: favourite.options[1]!.id,
          text: null
        }
      }))
      s.loaded("results", Option.some(results({ hidden: true, options: [] })))
        .expect(notice("Results show here once the Facilitator reveals them."))
        .toExist()
        .click(HtmlLocator.role("button", { name: "Change answer" }))
        .expect(notice("Your answer: No. Tap another option to change it."))
        .toExist()
        .expect(option("No")).toHaveAttribute("aria-pressed", "true")
    }))

  it.effect("sends a Word Cloud entry", () =>
    Effect.gen(function*() {
      const s = yield* participant(participantSnapshot({
        activePoll: {
          id: wordsId,
          kind: "wordCloud",
          question: words.question,
          options: []
        }
      }))
      const entry = HtmlLocator.role("textbox", { name: "Your answer" })
      s.keepPending("results")
        .type(entry, "typed")
        .expect(entry).toHaveValue("typed")
        .childEmit(Form, submitted)
        .expectExact(Respond)
        .check(({ pending }) =>
          assert.deepStrictEqual(pending[0]?.command.args, {
            pollId: wordsId,
            response: { text: "typed" }
          })
        )
        .resolve(
          Respond,
          participantSnapshot({
            activePoll: {
              id: wordsId,
              kind: "wordCloud",
              question: words.question,
              options: []
            },
            response: { pollId: wordsId, optionId: null, text: "typed" }
          })
        )
    }))
})
