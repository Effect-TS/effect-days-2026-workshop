import type { ActionFailure } from "#domain/Action"
import type { PollId } from "@workshop/domain"
import { Context, Effect, Layer } from "effect"
import {
  ApiClient,
  failingWithActionFailure
} from "../../api/services/ApiClient.ts"
import { Attr } from "../../telemetry/Spans.ts"

/**
 * The Facilitator's controls over a running Poll, shared by the Dashboard,
 * the results page and the Presenter View. Each component runs them through
 * its own Commands, which turn the outcome into its own messages. Every call
 * records its outcome and the Poll on the calling Command's span.
 */
export class PollControls extends Context.Service<
  PollControls,
  {
    readonly activate: (pollId: PollId) => Effect.Effect<void, ActionFailure>
    readonly close: (pollId: PollId) => Effect.Effect<void, ActionFailure>
    readonly revealResults: (
      pollId: PollId
    ) => Effect.Effect<void, ActionFailure>
    /** Leaves a Word Cloud entry out of its Poll's results. Live results views update over their live streams. */
    readonly hideEntry: (
      options: { readonly pollId: PollId; readonly text: string }
    ) => Effect.Effect<
      void,
      ActionFailure
    >
  }
>()("presentations/PollControls") {
  static readonly layer = Layer.effect(
    PollControls,
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return PollControls.of({
        activate: Effect.fnUntraced(function*(pollId: PollId) {
          yield* Effect.annotateCurrentSpan({ [Attr.pollId]: pollId })

          yield* failingWithActionFailure(
            client.facilitator.activatePoll({ params: { pollId } })
          )
        }),
        close: Effect.fnUntraced(function*(pollId: PollId) {
          yield* Effect.annotateCurrentSpan({ [Attr.pollId]: pollId })

          yield* failingWithActionFailure(
            client.facilitator.closePoll({ params: { pollId } })
          )
        }),
        revealResults: Effect.fnUntraced(function*(pollId: PollId) {
          yield* Effect.annotateCurrentSpan({ [Attr.pollId]: pollId })

          yield* failingWithActionFailure(
            client.facilitator.revealResults({ params: { pollId } })
          )
        }),
        hideEntry: Effect.fnUntraced(
          function*(
            { pollId, text }: { readonly pollId: PollId; readonly text: string }
          ) {
            yield* Effect.annotateCurrentSpan({
              [Attr.pollId]: pollId,
              [Attr.entryLength]: text.length
            })

            yield* failingWithActionFailure(
              client.facilitator.hideEntry({
                params: { pollId },
                payload: { text }
              })
            )
          }
        )
      })
    })
  )
}
