/**
 * The one SQLite-backed Durable Object that holds the whole Workshop
 * (ADR 0003). It hosts the HTTP API with the Workshop room service on its own
 * SQLite storage, through `@effect/sql-sqlite-do`. The room service migrates
 * the schema each time the object starts.
 *
 * It also keeps every live WebSocket with the hibernation API and pushes
 * snapshots down them after changes (see `LiveUpdates.ts`).
 */
import * as Cloudflare from "@alchemy.run/cloudflare"
import { SqliteClient } from "@effect/sql-sqlite-do"
import * as Http from "alchemy/Http"
import { ConfigProvider, Effect, Layer } from "effect"
import { HttpRouter } from "effect/http"
import { ApiLayer } from "./ApiLayer.ts"
import * as EmbedKeys from "./EmbedKeys.ts"
import * as FacilitatorIdentity from "./FacilitatorIdentity.ts"
import * as LiveSockets from "./LiveSockets.ts"
import { LiveUpdatesLayer } from "./LiveUpdates.ts"
import * as ParticipantIdentity from "./ParticipantIdentity.ts"
import * as WorkshopConfig from "./WorkshopConfig.ts"
import * as WorkshopRoom from "./WorkshopRoom.ts"

/** There is exactly one Workshop, so there is exactly one object, always addressed by this name. */
export const WORKSHOP_OBJECT_NAME = "workshop"

/** The venue is in Livorno: create the object in Western Europe. */
export const WORKSHOP_LOCATION_HINT = "weur"

export default class WorkshopObject extends Cloudflare.DurableObject<WorkshopObject>()(
  "WorkshopObject",
  Effect.gen(function* () {
    const state = yield* Cloudflare.DurableObjectState
    // Read in the Init phase, so Alchemy binds the secrets at deploy time.
    const config = yield* WorkshopConfig.config.pipe(Effect.orDie)

    // The Init phase returns the per-request Effect, so returning it unyielded is intended.
    // @effect-diagnostics-next-line returnEffectInGen:off
    return Effect.gen(function* () {
      // Facilitator identity config comes from the Worker's env (`Worker.ts`, `FacilitatorAccess.ts`).
      const env = yield* Cloudflare.WorkerConfigProvider()
      const fetch = yield* HttpRouter.toHttpEffect(
        Layer.mergeAll(ApiLayer, LiveUpdatesLayer).pipe(
          Layer.provide([
            WorkshopRoom.WorkshopRoomLayer,
            ParticipantIdentity.ParticipantIdentityLayer,
            EmbedKeys.EmbedKeysLayer
          ]),
          // Hibernatable WebSockets: found again by tag after the object wakes up.
          Layer.provide(LiveSockets.DurableObjectLiveSocketsLayer(state.raw)),
          // `storage` (not just `storage.sql`) gives the client real transactions.
          Layer.provide(SqliteClient.layer({ storage: state.raw.storage })),
          Layer.provide(FacilitatorIdentity.FacilitatorIdentityLayer.pipe(Layer.provide(ConfigProvider.layer(env)))),
          Layer.provide(Layer.succeed(WorkshopConfig.WorkshopConfig, config)),
          Layer.provide(Http.Platform)
        )
      )
      return {
        fetch,
        // Clients only send pings, which the runtime answers without waking the object.
        webSocketMessage: () => Effect.void,
        webSocketClose: (socket, code, reason) => socket.close(code === 1005 ? 1000 : code, reason),
        webSocketError: () => Effect.void
      }
    })
  })
) {}
