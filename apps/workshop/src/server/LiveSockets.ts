/**
 * The port the live updates use to reach WebSockets. The Durable Object
 * implements it with the hibernation API (`acceptWebSocket` with tags and
 * `getWebSockets(tag)`), so no socket lives only in memory. Tests use an
 * in-memory fake.
 */
import { Context, Effect, Layer } from "effect"
import type { HttpServerResponse } from "effect/http"
import { acceptWebSocketPair } from "alchemy/Workers/Workerd/WebSocket"
import type * as cf from "@cloudflare/workers-types"
import { LIVE_PING, LIVE_PONG } from "@workshop/domain"

export interface LiveSocket {
  readonly tags: ReadonlyArray<string>
  readonly send: (message: string) => Effect.Effect<void>
}

export class LiveSockets extends Context.Service<
  LiveSockets,
  {
    /** Accepts the WebSocket upgrade with these tags, sends `firstMessage`, and returns the upgrade response. */
    readonly accept: (
      tags: ReadonlyArray<string>,
      firstMessage: string
    ) => Effect.Effect<HttpServerResponse.HttpServerResponse>
    /** Every open socket carrying `tag`. */
    readonly withTag: (tag: string) => Effect.Effect<ReadonlyArray<LiveSocket>>
  }
>()("workshop/LiveSockets") {}

/**
 * Hibernatable WebSockets on a Durable Object's state. Also makes the
 * runtime answer `LIVE_PING` with `LIVE_PONG` without waking the object.
 */
export const DurableObjectLiveSocketsLayer = (state: cf.DurableObjectState) =>
  Layer.effect(
    LiveSockets,
    Effect.sync(() => {
      state.setWebSocketAutoResponse(new WebSocketRequestResponsePair(LIVE_PING, LIVE_PONG))
      return LiveSockets.of({
        accept: (tags, firstMessage) =>
          Effect.gen(function* () {
            const [response, socket] = yield* acceptWebSocketPair(
              { acceptWebSocket: (ws, socketTags) => Effect.sync(() => state.acceptWebSocket(ws.ws, socketTags)) },
              tags
            )
            yield* socket.send(firstMessage)
            return response
          }),
        withTag: (tag) =>
          Effect.sync(() =>
            state.getWebSockets(tag).map((ws) => ({
              tags: state.getTags(ws),
              send: (message: string) =>
                Effect.sync(() => {
                  try {
                    ws.send(message)
                  } catch {
                    // The socket closed between listing and sending; the client reconnects.
                  }
                })
            }))
          )
      })
    })
  )

declare const WebSocketRequestResponsePair: typeof cf.WebSocketRequestResponsePair
