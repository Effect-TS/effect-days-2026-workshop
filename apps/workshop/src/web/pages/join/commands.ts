import { ActionFailure, ParticipantView } from "#domain"
import { LiveParticipant } from "#queries"
import {
  annotated,
  ApiClient,
  Attr,
  expectedResponse,
  failingWithActionFailure,
  ParticipantWrites,
  ResultsWrites,
  withOutcome
} from "#services"
import { ParticipantSnapshot, PollId, ResponseInput } from "@workshop/domain"
import { Effect, Schema } from "effect"
import { Command } from "effect/ui"
import { evolve } from "effect/ui/UiStruct"
import { ParticipantPageMessage } from "./definition.ts"

export class JoinWithCode
  extends Command.Service<JoinWithCode>()("join/JoinWithCode", {
    args: { joinCode: Schema.String },
    success: ParticipantPageMessage
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ joinCode }) =>
        client.participant
          .join({ payload: { joinCode } })
          .pipe(
            withOutcome,
            Effect.match({
              onSuccess: () => ParticipantPageMessage.SucceededJoinWithCode(),
              onFailure: () => ParticipantPageMessage.FailedJoinWithCode()
            }),
            Effect.withSpan("web.join")
          )
    })
  )
}

export class Respond extends Command.Service<Respond>()("join/Respond", {
  args: { pollId: PollId, response: ResponseInput },
  success: ParticipantSnapshot,
  error: ActionFailure,
  // Queued, so quick changes of mind reach the server in order.
  mode: "queue",
  optimistic: ({ pollId, response }) => [
    LiveParticipant.patch(
      {},
      (view) =>
        ParticipantView.is("Joined")(view) &&
          view.snapshot.activePoll?.id === pollId
          ? ParticipantView.Joined({
            snapshot: evolve(view.snapshot, {
              response: expectedResponse(pollId, response)
            })
          })
          : view
    )
  ]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient
      const writes = yield* ParticipantWrites
      const results = yield* ResultsWrites

      return ({ pollId, response }) =>
        client.participant
          .respond({ params: { pollId }, payload: response })
          .pipe(
            results.track(pollId, {
              maybeFrom: writes.serverResponse(),
              to: expectedResponse(pollId, response)
            }),
            Effect.tap((snapshot) =>
              Effect.sync(() => writes.record(snapshot))
            ),
            failingWithActionFailure,
            annotated(
              "text" in response
                ? {
                  [Attr.pollId]: pollId,
                  [Attr.pollKind]: "wordCloud",
                  [Attr.entryLength]: response.text.length
                }
                : { [Attr.pollId]: pollId, [Attr.pollKind]: "multipleChoice" }
            )
          )
    })
  )
}

export const respond = (
  { pollId, response }: {
    readonly pollId: PollId
    readonly response: ResponseInput
  }
) =>
  Respond.make({ pollId, response }).pipe(
    Command.match({
      onSuccess: () => ParticipantPageMessage.SucceededRespond({ pollId }),
      onFailure: (failure) =>
        ParticipantPageMessage.FailedRespond({ pollId, failure })
    })
  )
