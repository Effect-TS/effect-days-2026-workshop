import { ActionFailure } from "#domain/Action"
import { ParticipantView } from "#domain/ParticipantView"
import { LiveParticipant } from "#queries/LiveParticipant"
import { LiveResults } from "#queries/LiveResults"
import { it } from "@effect/vitest"
import type { ParticipantSnapshot } from "@workshop/domain"
import { Deferred, Effect, Layer, Option, Stream } from "effect"
import { Component, Router } from "effect/ui"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { AppRoute } from "../../routes.ts"
import { participantSnapshot, results } from "../../testing/Samples.ts"
import {
  JoinWithCode,
  ParticipantPageMessage,
  ParticipantPageNoDeps,
  Respond
} from "./ParticipantPage.ts"

const refused = ActionFailure.Refused({
  message: "This Poll isn't active anymore."
})

/**
 * The page over a Participant whose live stream stays on `snapshot`, with a
 * `Respond` that waits for `answered` and then fails or succeeds as told.
 */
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
  Router.memory({ routes: AppRoute, url: "/join" }).pipe(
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
        { route: AppRoute.Join() }
      )
      yield* play.expect(Locator.text("Tap an option to answer.")).toExist()

      yield* play.click(yes)
      // Respond is still waiting: this is its optimistic patch.
      yield* play.expect(Locator.text("Your answer: Yes")).toExist()

      yield* Deferred.succeed(answered, Option.none())
      yield* play.expect(Locator.text(refused.message)).toExist()
      yield* play.expect(Locator.text("Tap an option to answer.")).toExist()
      yield* play.expect(yes).toHaveAttribute("aria-pressed", "false")
    }))
})
