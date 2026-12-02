/**
 * The port live updates use to accept WebSockets, list open ones, and schedule
 * background flushes.
 *
 * - `Worker.ts` implements `accept` by forwarding authenticated upgrades to `LiveHub`.
 * - `LiveHub.ts` uses `makeBroadcaster` directly against Cloudflare's hibernatable sockets.
 * - `test/TestApp.ts` implements all three with an in-memory fake.
 */
import { Context, Data, type Effect } from "effect"
import type { HttpServerRequest, HttpServerResponse } from "effect/http"

export interface LiveSocket {
  readonly tags: ReadonlyArray<string>
  /** Fails if the socket closed between listing and sending; the client reconnects. */
  readonly send: (message: string) => Effect.Effect<void, LiveSendFailed>
}

/** A message that could not be sent down a live socket. */
export class LiveSendFailed extends Data.TaggedError("LiveSendFailed")<{ readonly cause: unknown }> {}

export class WebSockets extends Context.Service<
  WebSockets,
  {
    /** Accepts the WebSocket upgrade with these tags, sends `firstMessage`, and returns the upgrade response. */
    readonly accept: (
      tags: ReadonlyArray<string>,
      firstMessage: string
    ) => Effect.Effect<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest>
    /** Every open socket carrying `tag`, or every open socket. */
    readonly list: (tag?: string) => Effect.Effect<ReadonlyArray<LiveSocket>>
    /**
     * Runs `effect` after the current request without holding up its
     * response, in the caller's context, keeping the request's event (and
     * its telemetry exporters) open until `effect` finishes.
     */
    readonly background: (effect: Effect.Effect<void>) => Effect.Effect<void>
  }
>()("workshop/WebSockets") {}
