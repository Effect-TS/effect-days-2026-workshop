import { ActionFailure, ParticipantView } from "#domain"
import { AppRoute } from "#routes"
import { assert, describe, it } from "@effect/vitest"
import type { ParticipantSnapshot } from "@workshop/domain"
import { Effect, Option } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Form, FormEvents } from "effect/ui/kit"
import { Locator } from "effect/ui/testing"
import {
  favourite,
  favouriteId,
  participantSnapshot,
  results,
  words,
  wordsId,
  yesId
} from "../../testing/Samples.ts"
import { JoinWithCode, Respond } from "./commands.ts"
import { ParticipantPageMessage } from "./definition.ts"
import { ParticipantPageNoDeps } from "./ParticipantPage.ts"

const route = AppRoute.Join()
const submitted = FormEvents.Submitted({ fields: {}, entries: [] })

const option = (name: string) => HtmlLocator.role("button", { name })
const notice = (text: string) => Locator.text(text)

const participant = Effect.fnUntraced(
  function*(snapshot: ParticipantSnapshot = participantSnapshot()) {
    const scene = yield* HtmlScene.make(ParticipantPageNoDeps, { route })

    return scene.loaded("participant", ParticipantView.Joined({ snapshot }))
  }
)

describe("ParticipantPage", () => {
  it.effect("says the link isn't valid when the Join Code is wrong", () =>
    Effect.gen(function*() {
      const scene = yield* HtmlScene.make(ParticipantPageNoDeps, {
        route: AppRoute.Join({ search: { code: "nope" } })
      })
      scene.resolve(JoinWithCode, ParticipantPageMessage.FailedJoinWithCode())
        .expect(HtmlLocator.role("heading", { name: "Can't join" })).toExist()
        .expect(
          notice("This link isn't valid. Scan the QR code on the screen again.")
        ).toExist()
    }))

  it.effect("asks to scan again once the Join Code changes", () =>
    Effect.gen(function*() {
      const scene = yield* HtmlScene.make(ParticipantPageNoDeps, { route })
      scene.loaded("participant", ParticipantView.SignedOut())
        .expect(
          notice(
            "The Join Code has changed. Scan the QR code on the screen again."
          )
        ).toExist()
    }))

  it.effect("waits for the next Poll", () =>
    Effect.gen(function*() {
      const scene = yield* participant(
        participantSnapshot({ activePoll: null })
      )
      scene.expect(HtmlLocator.role("heading", { name: "You're in" })).toExist()
    }))

  it.effect("shows an answer at once, then the Poll's results", () =>
    Effect.gen(function*() {
      const answered = participantSnapshot({
        response: { pollId: favouriteId, optionId: yesId, text: null }
      })
      const scene = yield* participant()
      scene.loaded("results", Option.some(results()))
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
        // A Scene doesn't run Respond's optimistic patch, so the test loads the
        // patched snapshot itself.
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
      const scene = yield* participant()
      scene.loaded("results", Option.some(results()))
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
      const scene = yield* participant(participantSnapshot({
        response: {
          pollId: favouriteId,
          optionId: favourite.options[1]!.id,
          text: null
        }
      }))
      scene.loaded(
        "results",
        Option.some(results({ hidden: true, options: [] }))
      )
        .expect(notice("Results show here once the Facilitator reveals them."))
        .toExist()
        .click(HtmlLocator.role("button", { name: "Change answer" }))
        .expect(notice("Your answer: No. Tap another option to change it."))
        .toExist()
        .expect(option("No")).toHaveAttribute("aria-pressed", "true")
    }))

  it.effect("sends a Word Cloud entry", () =>
    Effect.gen(function*() {
      const scene = yield* participant(participantSnapshot({
        activePoll: {
          id: wordsId,
          kind: "wordCloud",
          question: words.question,
          options: []
        }
      }))
      const entry = HtmlLocator.role("textbox", { name: "Your answer" })
      scene.keepPending("results")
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
