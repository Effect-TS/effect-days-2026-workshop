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

/**
 * Joins with `joinCode`, setting the Participant cookie. The `web.join` span
 * records why joining failed as `workshop.outcome`, never the code.
 */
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
        client.participant.join({ payload: { joinCode } }).pipe(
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

/**
 * Sets the Participant's Response to the Active Poll, failing with why it
 * didn't count. The new Response shows at once: an optimistic patch of
 * {@link LiveParticipant}, dropped if the server refuses it. Runs queue, so
 * quick changes of mind reach the server in the order they were made, and
 * the last one shows. Nothing is invalidated: the live stream brings the
 * server's snapshot, and `ParticipantWrites` covers it until then. The
 * Poll's results count the new Response at once too: `ResultsWrites` lays it
 * over {@link LiveResults} until the server's results count it.
 */
export class Respond extends Command.Service<Respond>()("join/Respond", {
  args: { pollId: PollId, response: ResponseInput },
  success: ParticipantSnapshot,
  error: ActionFailure,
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
        client.participant.respond({ params: { pollId }, payload: response })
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

/** Runs {@link Respond}, reporting back for `pollId`. */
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
