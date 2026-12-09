import { ActionFailure, ParticipantView } from "#domain"
import { AppRoute } from "#routes"
import { assert, describe, it } from "@effect/vitest"
import { MAX_ENTRY_LENGTH, type ParticipantSnapshot } from "@workshop/domain"
import { Effect, Option } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Form, FormEvents } from "effect/ui/kit"
import { Locator } from "effect/ui/testing"
import {
  favourite,
  favouriteId,
  noId,
  participantSnapshot,
  results,
  runningTimer,
  wordResults,
  words,
  wordsId,
  yesId
} from "../../testing/Samples.ts"
import { JoinWithCode, Respond } from "./commands.ts"
import { ParticipantPageMessage } from "./definition.ts"
import { ParticipantPageNoDeps } from "./ParticipantPage.ts"

const route = AppRoute.Poll()
const submitted = FormEvents.Submitted({ fields: {}, entries: [] })

const option = (name: string) => HtmlLocator.role("button", { name })
const notice = (text: string) => Locator.text(text)
const changeAnswer = HtmlLocator.role("button", { name: "Change answer" })
const yourAnswer = Locator.text("Your answer", { exact: true })
const chosenRow = Locator.attr("data-chosen", "true")
const ownChip = Locator.attr("data-own", "true")

const wordsPoll = {
  id: wordsId,
  kind: "wordCloud" as const,
  question: words.question,
  options: [],
  timer: null
}

const wordAnswered = (text: string) =>
  participant(participantSnapshot({
    activePoll: wordsPoll,
    response: { pollId: wordsId, optionId: null, text }
  }))

const participant = Effect.fnUntraced(
  function*(snapshot: ParticipantSnapshot = participantSnapshot()) {
    const scene = yield* HtmlScene.make(ParticipantPageNoDeps, { route })

    return scene.loaded("participant", ParticipantView.Joined({ snapshot }))
  }
)

describe("ParticipantPage", () => {
  it.effect("shows the time left on a Timed Poll above its question", () =>
    Effect.gen(function*() {
      const scene = yield* participant(participantSnapshot({
        activePoll: {
          ...participantSnapshot().activePoll!,
          timer: runningTimer
        }
      }))
      scene.loaded("results", Option.some(results({ timer: runningTimer })))
        .expect(notice("Closes in")).toExist()
        .expect(HtmlLocator.role("timer")).toHaveText("1:00")
        .expect(option("Yes")).toBeDisabled(false)
    }))

  it.effect("shows no countdown on a Poll without a timer", () =>
    Effect.gen(function*() {
      const scene = yield* participant()
      scene.loaded("results", Option.some(results()))
        .expect(HtmlLocator.role("timer")).toBeAbsent()
    }))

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
        .expect(changeAnswer).toExist()
        .expect(option("Yes")).toBeAbsent()
        .resolve(Respond, { ...answered, revision: 6 })
        .expect(changeAnswer).toExist()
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
        .click(changeAnswer)
        .expect(notice("Tap another option to change your answer."))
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
          options: [],
          timer: null
        }
      }))
      const entry = HtmlLocator.role("textbox", { name: "Your answer" })
      scene.keepPending("results")
        .expect(HtmlLocator.role("button", { name: "Send" })).toExist()
        .type(entry, "typed")
        .expect(entry).toHaveValue("typed")
        .expect(notice(`5/${MAX_ENTRY_LENGTH}`)).toExist()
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
              options: [],
              timer: null
            },
            response: { pollId: wordsId, optionId: null, text: "typed" }
          })
        )
    }))

  it.effect("offers to update a sent Word Cloud entry", () =>
    Effect.gen(function*() {
      const activePoll = {
        id: wordsId,
        kind: "wordCloud" as const,
        question: words.question,
        options: [],
        timer: null
      }
      const scene = yield* participant(participantSnapshot({
        activePoll,
        response: { pollId: wordsId, optionId: null, text: "typed" }
      }))
      scene.loaded("results", Option.some(results({ pollId: wordsId })))
        .click(changeAnswer)
        .expect(HtmlLocator.role("textbox", { name: "Your answer" }))
        .toHaveValue("typed")
        .expect(HtmlLocator.role("button", { name: "Update" })).toExist()
        .expect(notice("Sent. Edit it and press Update to change it."))
        .toExist()
    }))
  it.effect("tags the Participant's own option in the results", () =>
    Effect.gen(function*() {
      const scene = yield* participant(participantSnapshot({
        response: { pollId: favouriteId, optionId: noId, text: null }
      }))
      scene.loaded("results", Option.some(results()))
        .expect(yourAnswer).toHaveCount(1)
        .expect(Locator.inside(chosenRow, yourAnswer)).toExist()
        .expect(Locator.inside(chosenRow, Locator.text("No"))).toExist()
        .expect(Locator.inside(chosenRow, Locator.text("25%"))).toExist()
        .expect(notice("75%")).toExist()
        .expect(notice("4 responses")).toExist()
    }))

  it.effect("says how many others gave the same word", () =>
    Effect.gen(function*() {
      const scene = yield* wordAnswered("fun")
      scene.loaded(
        "results",
        Option.some(wordResults({
          entries: [{ text: "typed", count: 3 }, { text: "fun", count: 2 }],
          total: 5
        }))
      )
        .expect(notice("1 other also said “fun”")).toExist()
        .expect(ownChip).toHaveText("fun · 2")
        .expect(notice("typed · 3")).toExist()
        .expect(notice("5 responses")).toExist()
    }))

  it.effect("says when the Participant is the only one who gave a word", () =>
    Effect.gen(function*() {
      // Matches the stored entry the way the server normalises it.
      const scene = yield* wordAnswered("  Fun ")
      scene.loaded("results", Option.some(wordResults()))
        .expect(notice("You're the only one who said “fun”")).toExist()
        .expect(ownChip).toHaveText("fun · 1")
    }))

  it.effect("counts the words when the Participant's word is hidden", () =>
    Effect.gen(function*() {
      const scene = yield* wordAnswered("gone")
      scene.loaded("results", Option.some(wordResults()))
        .expect(notice("2 words so far")).toExist()
        .expect(ownChip).toBeAbsent()
    }))

  it.effect("keeps results hidden until the Facilitator reveals them", () =>
    Effect.gen(function*() {
      const scene = yield* wordAnswered("typed")
      scene.loaded("results", Option.some(wordResults({ hidden: true })))
        .expect(notice("Results hidden")).toExist()
        .expect(notice("Results show here once the Facilitator reveals them."))
        .toExist()
        .expect(notice("3 responses")).toExist()
        .expect(notice("typed · 2")).toBeAbsent()
        .expect(changeAnswer).toExist()
    }))
})
