import { ActionFailure } from "#domain"
import { GetPresentations } from "#queries"
import { annotated, ApiClient, Attr, failingWithActionFailure } from "#services"
import {
  Poll,
  PollId,
  ResultsSnapshot,
  TimedPollSeconds
} from "@workshop/domain"
import { Effect, Schema } from "effect"
import { Command } from "effect/ui"

export class ActivatePoll
  extends Command.Service<ActivatePoll>()("web.ActivatePoll", {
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
        client.facilitator
          .activatePoll({ params: { pollId } })
          .pipe(failingWithActionFailure, annotated({ [Attr.pollId]: pollId }))
    })
  )
}

/**
 * Activates the Poll with a time limit. The server answers before the Poll
 * is active, and the live snapshots bring the running timer.
 */
export class StartTimedPoll
  extends Command.Service<StartTimedPoll>()("web.StartTimedPoll", {
    args: { pollId: PollId, seconds: TimedPollSeconds },
    error: ActionFailure,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ pollId, seconds }) =>
        client.facilitator
          .startTimedPoll({ params: { pollId }, payload: { seconds } })
          .pipe(
            failingWithActionFailure,
            annotated({
              [Attr.pollId]: pollId,
              [Attr.timedPollSeconds]: seconds
            })
          )
    })
  )
}

export class ClosePoll extends Command.Service<ClosePoll>()("web.ClosePoll", {
  args: { pollId: PollId },
  success: Poll,
  error: ActionFailure,
  invalidates: () => [GetPresentations]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ pollId }) =>
        client.facilitator
          .closePoll({ params: { pollId } })
          .pipe(failingWithActionFailure, annotated({ [Attr.pollId]: pollId }))
    })
  )
}

export class RevealResults
  extends Command.Service<RevealResults>()("web.RevealResults", {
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
        client.facilitator
          .revealResults({ params: { pollId } })
          .pipe(failingWithActionFailure, annotated({ [Attr.pollId]: pollId }))
    })
  )
}

export class HideEntry extends Command.Service<HideEntry>()("web.HideEntry", {
  args: { pollId: PollId, text: Schema.String },
  success: ResultsSnapshot,
  error: ActionFailure
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ pollId, text }) =>
        client.facilitator
          .hideEntry({
            params: { pollId },
            payload: { text }
          })
          .pipe(
            failingWithActionFailure,
            annotated({
              [Attr.pollId]: pollId,
              [Attr.entryLength]: text.length
            })
          )
    })
  )
}
