import type { ActionResult } from "#domain/ActionResult"
import type { PollId } from "@workshop/domain"
import { Context, Effect, Layer } from "effect"
import { makeApiClient, TEXT_LENGTH, toActionResult } from "../../api/ApiClient.ts"
import { Attr } from "../../telemetry/Spans.ts"

/**
 * The Facilitator's controls over a running Poll, shared by the Dashboard,
 * the results page and the Presenter View. Each component runs them through
 * its own Commands. Every call records its outcome and the Poll on the
 * calling Command's span, and never fails: a refusal is an `ActionResult`
 * with the words to show.
 */
export class PollControls extends Context.Service<
  PollControls,
  {
    readonly activate: (pollId: PollId) => Effect.Effect<ActionResult>
    readonly close: (pollId: PollId) => Effect.Effect<ActionResult>
    readonly revealResults: (pollId: PollId) => Effect.Effect<ActionResult>
    /** Leaves a Word Cloud entry out of its Poll's results. Live results views update over their live streams. */
    readonly hideEntry: (options: { readonly pollId: PollId; readonly text: string }) => Effect.Effect<ActionResult>
  }
>()("presentations/PollControls") {
  static readonly layer = Layer.effect(
    PollControls,
    Effect.gen(function*() {
      const client = yield* makeApiClient

      return PollControls.of({
        activate: Effect.fnUntraced(function*(pollId: PollId) {
          yield* Effect.annotateCurrentSpan({ [Attr.pollId]: pollId })
          return yield* toActionResult(client.facilitator.activatePoll({ params: { pollId } }))
        }),
        close: Effect.fnUntraced(function*(pollId: PollId) {
          yield* Effect.annotateCurrentSpan({ [Attr.pollId]: pollId })
          return yield* toActionResult(client.facilitator.closePoll({ params: { pollId } }))
        }),
        revealResults: Effect.fnUntraced(function*(pollId: PollId) {
          yield* Effect.annotateCurrentSpan({ [Attr.pollId]: pollId })
          return yield* toActionResult(client.facilitator.revealResults({ params: { pollId } }))
        }),
        hideEntry: Effect.fnUntraced(function*({ pollId, text }: { readonly pollId: PollId; readonly text: string }) {
          yield* Effect.annotateCurrentSpan({ [Attr.pollId]: pollId, [TEXT_LENGTH]: text.length })
          return yield* toActionResult(client.facilitator.hideEntry({ params: { pollId }, payload: { text } }))
        })
      })
    })
  )
}
