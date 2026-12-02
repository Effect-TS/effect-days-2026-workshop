/**
 * The port the live updates use to reach WebSockets. The Durable Object
 * implements it with the hibernation API (`acceptWebSocket` with tags and
 * `getWebSockets(tag)`), so no socket lives only in memory. Tests use an
 * in-memory fake.
 */
import { Context, Data, Effect, Layer } from "effect"
import type { HttpServerResponse } from "effect/http"
import { acceptWebSocketPair } from "alchemy/Workers/Workerd/WebSocket"
import type * as cf from "@cloudflare/workers-types"
import { LIVE_PING, LIVE_PONG } from "@workshop/domain"

export interface LiveSocket {
  readonly tags: ReadonlyArray<string>
  /** Fails if the socket closed between listing and sending; the client reconnects. */
  readonly send: (message: string) => Effect.Effect<void, LiveSendFailed>
}

/** A message that could not be sent down a live socket. */
export class LiveSendFailed extends Data.TaggedError("LiveSendFailed")<{ readonly cause: unknown }> {}

export class LiveSockets extends Context.Service<
  LiveSockets,
  {
    /** Accepts the WebSocket upgrade with these tags, sends `firstMessage`, and returns the upgrade response. */
    readonly accept: (
      tags: ReadonlyArray<string>,
      firstMessage: string
    ) => Effect.Effect<HttpServerResponse.HttpServerResponse>
    /** Every open socket carrying `tag`, or every open socket. */
    readonly withTag: (tag?: string) => Effect.Effect<ReadonlyArray<LiveSocket>>
    /**
     * Runs `effect` after the current request without holding up its
     * response, in the caller's context, keeping the request's event (and
     * its telemetry exporters) open until `effect` finishes.
     */
    readonly background: (effect: Effect.Effect<void>) => Effect.Effect<void>
  }
>()("workshop/LiveSockets") {}

/**
 * Hibernatable WebSockets on a Durable Object's state. Also makes the
 * runtime answer `LIVE_PING` with `LIVE_PONG` without waking the object.
 * `background` is the object's `waitUntil`, run with the caller's context.
 */
export const DurableObjectLiveSocketsLayer = (
  state: cf.DurableObjectState,
  background: (effect: Effect.Effect<void>) => Effect.Effect<void>
) =>
  Layer.effect(
    LiveSockets,
    Effect.sync(() => {
      state.setWebSocketAutoResponse(new WebSocketRequestResponsePair(LIVE_PING, LIVE_PONG))
      return LiveSockets.of({
        accept: Effect.fnUntraced(function* (tags, firstMessage) {
          const [response, socket] = yield* acceptWebSocketPair(
            { acceptWebSocket: (ws, socketTags) => Effect.sync(() => state.acceptWebSocket(ws.ws, socketTags)) },
            tags
          )
          yield* socket.send(firstMessage)
          return response
        }),
        withTag: Effect.fnUntraced(function* (tag) {
          return state.getWebSockets(tag).map((ws) => ({
            tags: state.getTags(ws),
            send: (message: string) =>
              Effect.try({
                try: () => ws.send(message),
                catch: (cause) => new LiveSendFailed({ cause })
              })
          }))
        }),
        background
      })
    })
  )

declare const WebSocketRequestResponsePair: typeof cf.WebSocketRequestResponsePair
