import { ActionFailure, ParticipantView } from "#domain"
import { LiveParticipant, LiveResults } from "#queries"
import { AppRoute } from "#routes"
import { it } from "@effect/vitest"
import type { ParticipantSnapshot } from "@workshop/domain"
import { Deferred, Effect, Layer, Option, Stream } from "effect"
import { TestClock } from "effect/testing"
import { Component, Router } from "effect/ui"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import {
  participantSnapshot,
  results,
  runningTimer
} from "../../testing/Samples.ts"
import { JoinWithCode, Respond } from "./commands.ts"
import { ParticipantPageMessage } from "./definition.ts"
import { ParticipantPageNoDeps } from "./ParticipantPage.ts"

const refused = ActionFailure.Refused({
  message: "This Poll isn't active anymore."
})

const ParticipantPageTest = (
  { answered, snapshot }: {
    readonly snapshot: ParticipantSnapshot
    readonly answered: Deferred.Deferred<Option.Option<ParticipantSnapshot>>
  }
) =>
  ParticipantPageNoDeps.pipe(
    Component.provide(Layer.mergeAll(
      LiveParticipant.toLayer(() =>
        Stream.make(ParticipantView.Joined({ snapshot })).pipe(
          Stream.concat(Stream.never)
        )
      ),
      LiveResults.toLayer(({ pollId }) =>
        Stream.make(Option.some(results({ pollId }))).pipe(
          Stream.concat(Stream.never)
        )
      ),
      Respond.toLayer(() =>
        Deferred.await(answered).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.fail(refused),
              onSome: Effect.succeed
            })
          )
        )
      ),
      JoinWithCode.toLayer(() =>
        Effect.succeed(ParticipantPageMessage.SucceededJoinWithCode())
      )
    ))
  )

const yes = HtmlLocator.role("button", { name: "Yes" })

it.layer(
  Router.memory({ routes: AppRoute, url: "/poll" }).pipe(
    Layer.provideMerge(TestHost.layer())
  ),
  {
    buildPerTest: true
  }
)("ParticipantPage", (it) => {
  it.effect("shows an answer before the server takes it, and drops it when the server refuses it", () =>
    Effect.gen(function*() {
      const answered = yield* Deferred.make<
        Option.Option<ParticipantSnapshot>
      >()
      const play = yield* HtmlPlay.make(
        ParticipantPageTest({ snapshot: participantSnapshot(), answered }),
        { route: AppRoute.Poll() }
      )
      yield* play.expect(Locator.text("Tap an option to answer.")).toExist()

      yield* play.click(yes)
      yield* play.expect(HtmlLocator.role("button", { name: "Change answer" }))
        .toExist()
      yield* play.expect(Locator.text("Your answer", { exact: true }))
        .toExist()

      yield* Deferred.succeed(answered, Option.none())
      yield* play.expect(Locator.text(refused.message)).toExist()
      yield* play.expect(Locator.text("Tap an option to answer.")).toExist()
      yield* play.expect(yes).toHaveAttribute("aria-pressed", "false")
    }))

  it.effect("counts down a Timed Poll and locks the answer when time is up", () =>
    Effect.gen(function*() {
      const answered = yield* Deferred.make<
        Option.Option<ParticipantSnapshot>
      >()
      const snapshot = participantSnapshot()
      const play = yield* HtmlPlay.make(
        ParticipantPageTest({
          snapshot: participantSnapshot({
            activePoll: { ...snapshot.activePoll!, timer: runningTimer }
          }),
          answered
        }),
        { route: AppRoute.Poll() }
      )
      const timer = HtmlLocator.role("timer")
      yield* play.expect(timer).toHaveText("1:00")

      yield* TestClock.adjust("45 seconds")
      yield* play.expect(timer).toHaveText("0:15")
      yield* play.expect(Locator.text("Closes in")).toExist()

      yield* TestClock.adjust("10 seconds")
      yield* play.expect(timer).toHaveText("0:05")
      yield* play.expect(Locator.text("Closing soon")).toExist()

      yield* TestClock.adjust("5 seconds")
      yield* play.expect(Locator.text("Time's up")).toExist()
      yield* play.expect(timer).toBeAbsent()
      yield* play.expect(yes).toBeDisabled()
    }))
})
