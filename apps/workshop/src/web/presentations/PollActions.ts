/**
 * The Facilitator's controls over a running Poll, issued by the Dashboard,
 * the results page and the Presenter View. Each Command succeeds with what
 * the server sent back and fails with an `ActionFailure`, so each caller maps
 * the outcome to its own messages with `Command.match`. Every run records the
 * Poll on its span.
 */
import { ActionFailure } from "#domain/Action"
import { GetPresentations } from "#queries/GetPresentations"
import { Poll, PollId, ResultsSnapshot } from "@workshop/domain"
import { Effect, Schema } from "effect"
import { Command } from "effect/ui"
import {
  ApiClient,
  failingWithActionFailure
} from "../api/services/ApiClient.ts"
import { annotated, Attr } from "../telemetry/Spans.ts"

export class ActivatePoll
  extends Command.Service<ActivatePoll>()("presentations/ActivatePoll", {
    args: { pollId: PollId },
    success: Poll,
    error: ActionFailure,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ pollId }) =>
        client.facilitator.activatePoll({ params: { pollId } }).pipe(
          failingWithActionFailure,
          annotated({ [Attr.pollId]: pollId })
        )
    })
  )
}

export class ClosePoll
  extends Command.Service<ClosePoll>()("presentations/ClosePoll", {
    args: { pollId: PollId },
    success: Poll,
    error: ActionFailure,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ pollId }) =>
        client.facilitator.closePoll({ params: { pollId } }).pipe(
          failingWithActionFailure,
          annotated({ [Attr.pollId]: pollId })
        )
    })
  )
}

export class RevealResults
  extends Command.Service<RevealResults>()("presentations/RevealResults", {
    args: { pollId: PollId },
    success: Poll,
    error: ActionFailure,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ pollId }) =>
        client.facilitator.revealResults({ params: { pollId } }).pipe(
          failingWithActionFailure,
          annotated({ [Attr.pollId]: pollId })
        )
    })
  )
}

/** Leaves a Word Cloud entry out of its Poll's results. Live results views update over their live streams. */
export class HideEntry
  extends Command.Service<HideEntry>()("presentations/HideEntry", {
    args: { pollId: PollId, text: Schema.String },
    success: ResultsSnapshot,
    error: ActionFailure
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ pollId, text }) =>
        client.facilitator.hideEntry({
          params: { pollId },
          payload: { text }
        }).pipe(
          failingWithActionFailure,
          annotated({
            [Attr.pollId]: pollId,
            [Attr.entryLength]: text.length
          })
        )
    })
  )
}
