/**
 * The Embed's side of the control protocol (ADR 0005). The parent window
 * (the Slidev `<LivePoll>` component) posts an `EmbedControlMessage` to the
 * Embed iframe; the Embed calls Embed control with the Embed Key from the
 * message and posts an `EmbedControlResult` back to the parent.
 *
 * Only messages from `window.parent` are handled. The Embed Key is what
 * authorizes the call, so any parent origin may send one.
 *
 * Each message is traced as `web.EmbedControl.control` with the Poll, the
 * request and the failure's `_tag`, which the result posted back collapses.
 * The Embed Key goes in the `Authorization` header, which spans never record.
 */
import { Api, EmbedControlMessage, type EmbedControlResult, type PollId } from "@workshop/domain"
import { Effect, Option, Queue, Schema, Stream } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { Attr, withOutcome } from "./Spans.ts"

/** Handles every control message the parent posts, emitting each result after replying to the parent. */
export const fromParent = (pollId: PollId): Stream.Stream<EmbedControlResult, never, HttpClient.HttpClient> =>
  Stream.callback<{ readonly message: EmbedControlMessage; readonly origin: string }>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const listener = (event: MessageEvent) => {
          if (event.source !== window.parent || window.parent === window) return
          const message = decodeMessage(event.data)
          if (Option.isSome(message)) {
            Queue.offerUnsafe(queue, { message: message.value, origin: event.origin })
          }
        }
        window.addEventListener("message", listener)
        return listener
      }),
      (listener) => Effect.sync(() => window.removeEventListener("message", listener))
    )
  ).pipe(
    Stream.mapEffect(({ message, origin }) =>
      control(pollId, message).pipe(
        Effect.tap((result) => Effect.sync(() => window.parent.postMessage(result, origin === "null" ? "*" : origin)))
      )
    )
  )

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const decodeMessage = Schema.decodeUnknownOption(EmbedControlMessage)

function control(pollId: PollId, message: EmbedControlMessage) {
  return Effect.gen(function* () {
    const client = yield* HttpApiClient.make(Api, {
      baseUrl: location.origin,
      transformClient: HttpClient.mapRequest(HttpClientRequest.bearerToken(message.embedKey))
    })
    const call =
      message.type === "workshop:activate"
        ? client.embed.activatePoll({ params: { pollId } })
        : client.embed.closePoll({ params: { pollId } })
    return yield* call
  }).pipe(
    withOutcome,
    Effect.match({
      onSuccess: (): EmbedControlResult => ({ type: "workshop:result", request: message.type, ok: true }),
      onFailure: (error): EmbedControlResult => ({
        type: "workshop:result",
        request: message.type,
        ok: false,
        error:
          error._tag === "Unauthorized"
            ? "The Embed Key is missing, expired or revoked."
            : "The Poll couldn't be changed."
      })
    }),
    Effect.withSpan("web.EmbedControl.control", {
      root: true,
      attributes: {
        [Attr.pollId]: pollId,
        "workshop.embed.request": message.type === "workshop:activate" ? "activate" : "close"
      }
    })
  )
}
