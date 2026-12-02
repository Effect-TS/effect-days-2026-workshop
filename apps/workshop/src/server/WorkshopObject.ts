/**
 * The one SQLite-backed Durable Object that holds the whole Workshop
 * (ADR 0003). It hosts the HTTP API with the Workshop room service on its own
 * SQLite storage, through `@effect/sql-sqlite-do`. The room service migrates
 * the schema each time the object starts.
 *
 * It also keeps every live WebSocket with the hibernation API and pushes
 * snapshots down them after changes (see `LiveUpdates.ts`).
 *
 * Telemetry exporters exist only per event (Alchemy builds them into each
 * request's scope), so the object's start is reported on its first event.
 */
import * as Cloudflare from "@alchemy.run/cloudflare"
import { SqliteClient } from "@effect/sql-sqlite-do"
import type * as cf from "@cloudflare/workers-types"
import * as Alchemy from "alchemy"
import * as Http from "alchemy/Http"
import type { WebSocket } from "alchemy/Workers/Workerd/WebSocket"
import { Clock, ConfigProvider, Context, Effect, Layer, Logger, type Scope, Tracer } from "effect"
import { HttpRouter } from "effect/http"
import { ApiLayer } from "./Api.ts"
import * as EmbedKeys from "./EmbedKeys.ts"
import * as FacilitatorIdentity from "./FacilitatorIdentity.ts"
import * as LiveSockets from "./LiveSockets.ts"
import { LiveUpdatesLayer, liveRoleOf } from "./LiveUpdates.ts"
import * as ParticipantIdentity from "./ParticipantIdentity.ts"
import * as Telemetry from "./Telemetry.ts"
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
      const startedAt = yield* Clock.currentTimeMillis
      // Facilitator identity config comes from the Worker's env (`Worker.ts`, `FacilitatorAccess.ts`).
      const env = yield* Cloudflare.WorkerConfigProvider()
      const runtime = yield* Alchemy.RuntimeContext
      const startup = Telemetry.StartupReport.of({ migrations: [] })
      // `waitUntil` runs the flush with the calling request's context: its exporters, kept open until it ends.
      const background = (effect: Effect.Effect<void>) =>
        state.waitUntil(effect).pipe(Effect.provideService(Alchemy.RuntimeContext, runtime))
      const fetch = yield* HttpRouter.toHttpEffect(
        Layer.mergeAll(ApiLayer, LiveUpdatesLayer).pipe(
          Layer.provide([
            WorkshopRoom.WorkshopRoomLayer,
            ParticipantIdentity.ParticipantIdentityLayer,
            EmbedKeys.EmbedKeysLayer
          ]),
          // Hibernatable WebSockets: found again by tag after the object wakes up.
          Layer.provide(LiveSockets.DurableObjectLiveSocketsLayer(state.raw, background)),
          // `storage` (not just `storage.sql`) gives the client real transactions.
          Layer.provide(SqliteClient.layer({ storage: state.raw.storage })),
          Layer.provide(FacilitatorIdentity.FacilitatorIdentityLayer.pipe(Layer.provide(ConfigProvider.layer(env)))),
          Layer.provide(Layer.succeed(WorkshopConfig.WorkshopConfig, config)),
          Layer.provide(Layer.succeed(Telemetry.StartupReport, startup)),
          Layer.provide(Http.Platform)
        )
      ).pipe(
        // HttpApi handlers run with the context they were built in over the
        // request's. Built here, outside any event, that context carries the
        // isolate's console logger, which would shadow each event's OTLP
        // logger; drop it (and any tracer or span) so the event's win.
        Effect.updateContext((context: Context.Context<Scope.Scope>) =>
          Context.omit(Logger.CurrentLoggers, Tracer.Tracer, Tracer.ParentSpan)(context)
        )
      )
      const startDurationMillis = (yield* Clock.currentTimeMillis) - startedAt
      const reportStart = yield* Effect.cached(
        Effect.gen(function* () {
          yield* Telemetry.count(Telemetry.durableObjectStarts)
          for (const migration of startup.migrations) {
            yield* Telemetry.event("migrated", {
              [Telemetry.Attr.migrationTable]: migration.table,
              [Telemetry.Attr.migrationName]: migration.name
            })
          }
          yield* Effect.logInfo("Workshop object started").pipe(
            Effect.annotateLogs({
              [Telemetry.Attr.migrationsApplied]: startup.migrations.map((migration) => migration.name).join(","),
              [Telemetry.Attr.startDurationMs]: startDurationMillis
            })
          )
        }).pipe(
          Effect.withSpan("WorkshopObject.start", {
            attributes: {
              [Telemetry.Attr.migrationsApplied]: startup.migrations.length,
              [Telemetry.Attr.startDurationMs]: startDurationMillis
            }
          })
        )
      )
      return {
        fetch: Effect.andThen(reportStart, fetch).pipe(Telemetry.withTracerLogger),
        // Clients only send pings, which the runtime answers without waking the object.
        webSocketMessage: () => Effect.void,
        webSocketClose: Effect.fnUntraced(
          function* (socket: WebSocket, code: number, reason: string) {
            const role = liveRoleOf(tagsOf(state.raw, socket)) ?? "unknown"
            yield* Effect.annotateCurrentSpan({ [Telemetry.Attr.liveRole]: role, [Telemetry.Attr.liveCloseCode]: code })
            if (!NORMAL_CLOSE_CODES.has(code)) {
              yield* Effect.logWarning("Live socket closed abnormally").pipe(
                Effect.annotateLogs({ [Telemetry.Attr.liveRole]: role, [Telemetry.Attr.liveCloseCode]: code })
              )
            }
            yield* socket.close(code === 1005 ? 1000 : code, reason)
          },
          Effect.withSpan("LiveSockets.close"),
          Telemetry.withTracerLogger
        ),
        webSocketError: () => Effect.void
      }
    })
  }).pipe(
    // The init Effect is the object's entry point: Alchemy reads the per-event telemetry layer from here.
    // @effect-diagnostics-next-line strictEffectProvide:off
    Effect.provide(Alchemy.Telemetry.layer(Telemetry.EventLayer))
  )
) {}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** Normal closure, going away (a page closed or navigated) and no status given. */
const NORMAL_CLOSE_CODES: ReadonlySet<number> = new Set([1000, 1001, 1005])

/** A socket's tags, or none if the runtime no longer has them. */
function tagsOf(state: cf.DurableObjectState, socket: WebSocket): ReadonlyArray<string> {
  try {
    return state.getTags(socket.ws)
  } catch {
    return []
  }
}
