import { ActionFailure } from "#domain"
import { GetPresentations } from "#queries"
import { annotated, ApiClient, Attr, failingWithActionFailure } from "#services"
import { PollId } from "@workshop/domain"
import { Effect, Option, Schema } from "effect"
import { Command, Component } from "effect/ui"
import { PresenterPageMessage } from "./definition.ts"

export class StepPoll extends Command.Service<StepPoll>()("web.StepPoll", {
  args: {
    direction: Schema.Literals(["next", "previous"]),
    maybeFrom: Schema.Option(PollId),
    to: PollId
  },
  error: ActionFailure,
  invalidates: () => [GetPresentations]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ direction, maybeFrom, to }) =>
        client.facilitator
          .activatePoll({ params: { pollId: to } })
          .pipe(
            failingWithActionFailure,
            // On the Command's own `web.StepPoll` span.
            annotated({
              [Attr.pollId]: to,
              "workshop.presenter.direction": direction,
              ...Option.match(maybeFrom, {
                onNone: () => ({}),
                onSome: (from) => ({ "workshop.presenter.from": from })
              }),
              "workshop.presenter.to": to
            })
          )
    })
  )
}

/** Browsers allow full screen only right after a key press or click. */
export const EnterFullScreen = Command.make(
  "web.EnterFullScreen",
  { args: {} },
  () =>
    Effect.promise(() =>
      document.documentElement
        .requestFullscreen()
        .catch(() => undefined)
    ).pipe(
      Effect.as(Component.noop)
    )
)

export const reportFailure = Command.match({
  onSuccess: () => Component.noop,
  onFailure: (failure: ActionFailure) =>
    PresenterPageMessage.FailedPollAction({ failure })
})
