/**
 * The thin hibernatable WebSocket Durable Object (`LiveHub`).
 *
 * It owns no HTTP API, no auth, and no SQLite storage:
 * - `fetch` accepts already-authenticated WebSocket upgrades forwarded by
 *   `Worker.ts`, tags them for hibernation, and sends the initial snapshot.
 * - `notify` receives batches of committed `WorkshopChange` events from the
 *   Queue consumer in `Worker.ts`, coalesces them over `BATCH_WINDOW`, reads
 *   the affected snapshots from D1, and pushes them down matching sockets.
 * - `webSocketClose` completes the close handshake.
 */
import * as Cloudflare from "@alchemy.run/cloudflare"
import * as SQL from "@alchemy.run/cloudflare/D1/SQL"
import type * as cf from "@cloudflare/workers-types"
import { LIVE_PING, LIVE_PONG } from "@workshop/domain"
import * as Alchemy from "alchemy"
import { Effect, Layer, Schema } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { SqlClient } from "effect/sql"
import * as HttpTracing from "./HttpTracing.ts"
import { makeBroadcaster } from "./LiveUpdates.ts"
import { LiveSendFailed } from "./WebSockets.ts"
import { LIVE_FIRST_MESSAGE_HEADER, LIVE_TAGS_HEADER, WorkshopDb } from "./WorkshopInfra.ts"
import * as WorkshopRoom from "./WorkshopRoom.ts"

const TagsJson = Schema.fromJsonString(Schema.Array(Schema.String))

export default class LiveHub extends Cloudflare.DurableObject<LiveHub>()(
  "LiveHub",
  Effect.gen(function* () {
    const db = yield* WorkshopDb
    const d1 = yield* Cloudflare.D1.QueryDatabase(db)
    const sql = yield* SQL.D1(d1)

    // The Init phase returns the per-activation Effect, so returning it unyielded is intended.
    // @effect-diagnostics-next-line returnEffectInGen:off
    return Effect.gen(function* () {
      const state = yield* Cloudflare.DurableObjectState
      yield* state.setWebSocketAutoResponse(new WebSocketRequestResponsePair(LIVE_PING, LIVE_PONG))

      const room = yield* WorkshopRoom.make.pipe(Effect.provideService(SqlClient.SqlClient, sql))
      const broadcaster = yield* makeBroadcaster({
        room,
        list: Effect.fnUntraced(function* (tag) {
          return state.raw.getWebSockets(tag).map((ws) => ({
            tags: state.raw.getTags(ws),
            send: (message: string) =>
              Effect.try({
                try: () => ws.send(message),
                catch: (cause) => new LiveSendFailed({ cause })
              })
          }))
        }),
        schedule: (effect) => state.waitUntil(effect)
      })

      return {
        fetch: Effect.gen(function* () {
          const request = yield* HttpServerRequest.HttpServerRequest
          const rawTags = request.headers[LIVE_TAGS_HEADER]
          const firstMessage = request.headers[LIVE_FIRST_MESSAGE_HEADER]
          if (rawTags === undefined || firstMessage === undefined) {
            return HttpServerResponse.text("Missing live upgrade metadata.", { status: 400 })
          }
          const tags = yield* Schema.decodeEffect(TagsJson)(rawTags).pipe(Effect.orDie)
          const [response, socket] = yield* Cloudflare.upgrade({ tags })
          yield* socket.send(firstMessage)
          return response
        }),
        notify: Effect.fn("LiveHub.notify")(function* (changes: ReadonlyArray<WorkshopRoom.WorkshopChange>) {
          for (const change of changes) {
            yield* broadcaster.record(change)
          }
        }),
        webSocketClose: (socket: Cloudflare.WebSocket, code: number, reason: string) =>
          socket.close(code === 1005 ? 1000 : code, reason)
      }
    })
  }).pipe(
    // The init Effect is the object's entry point: Alchemy reads the per-event telemetry layer from here.
    // @effect-diagnostics-next-line strictEffectProvide:off
    Effect.provide(Layer.mergeAll(Alchemy.Telemetry.layer(HttpTracing.EventLayer), Cloudflare.D1.QueryDatabaseBinding))
  )
) {}

declare const WebSocketRequestResponsePair: typeof cf.WebSocketRequestResponsePair
