import { ActionFailure } from "#domain"
import { GetPresentations } from "#queries"
import { annotated, ApiClient, Attr, failingWithActionFailure } from "#services"
import { PollId } from "@workshop/domain"
import { Effect, Option, Schema } from "effect"
import { Command, Component } from "effect/ui"
import { PresenterPageMessage } from "./definition.ts"

/**
 * The arrows: activates `to`, the Poll after or before `maybeFrom` (the Poll
 * on screen or last shown, or none when none has been), traced as
 * `web.PresenterPage.navigate`.
 */
export class StepPoll
  extends Command.Service<StepPoll>()("presenter/StepPoll", {
    args: {
      direction: Schema.Literals(["next", "previous"]),
      maybeFrom: Schema.Option(PollId),
      to: PollId
    },
    error: ActionFailure,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ direction, maybeFrom, to }) =>
        client.facilitator.activatePoll({ params: { pollId: to } }).pipe(
          Effect.withSpan("web.PresenterPage.navigate", {
            // No `from`: no Poll had been shown yet.
            attributes: {
              "workshop.presenter.direction": direction,
              ...Option.match(maybeFrom, {
                onNone: () => ({}),
                onSome: (from) => ({ "workshop.presenter.from": from })
              }),
              "workshop.presenter.to": to
            }
          }),
          failingWithActionFailure,
          annotated({ [Attr.pollId]: to })
        )
    })
  )
}

/** Puts the whole page in full screen, for projecting. Needs a key press or click just before. */
export const EnterFullScreen = Command.make(
  "workshop/EnterFullScreen",
  { args: {} },
  () =>
    Effect.promise(() =>
      document.documentElement.requestFullscreen().catch(() => undefined)
    ).pipe(
      Effect.as(Component.noop)
    )
)

/** A Poll action reports nothing when it succeeds, and why it failed when it doesn't. */
export const reportFailure = Command.match({
  onSuccess: () => Component.noop,
  onFailure: (failure: ActionFailure) =>
    PresenterPageMessage.FailedPollAction({ failure })
})
