/**
 * The stateless Cloudflare Worker. It serves the built frontend from `dist/`
 * as static assets, hosts the full HTTP API and authentication gates backed by
 * Cloudflare D1 (`WorkshopDb`), publishes committed changes to
 * `WorkshopChangesQueue`, consumes batches from that queue to notify
 * `LiveHub`, and forwards authenticated WebSocket upgrades to `LiveHub`.
 *
 * Telemetry: with `OTEL_EXPORTER_OTLP_ENDPOINT` bound (the local stack or
 * `.env` under `alchemy dev`; unbound, and so off, in production unless
 * configured; see `OtlpConfig.ts`), Alchemy exports each event's traces, logs
 * and metrics there. The Worker also relays the browser's OTLP posts to it
 * (`OTLP_PROXY_PREFIX`), so they never hit D1 or `LiveHub`.
 */
import * as Cloudflare from "@alchemy.run/cloudflare"
import * as SQL from "@alchemy.run/cloudflare/D1/SQL"
import { EMBED_PAGE_PREFIX, OTLP_PROXY_STATUS_PATH } from "@workshop/domain"
import * as Alchemy from "alchemy"
import * as Http from "alchemy/Http"
import { Config, ConfigProvider, Context, Effect, Layer, Option, Scope, Stream } from "effect"
import { Headers, HttpClient, HttpClientRequest, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { ApiLayer } from "./Api.ts"
import * as EmbedKeys from "./EmbedKeys.ts"
import { WORKSHOP_DOMAIN } from "./FacilitatorAccess.ts"
import * as FacilitatorIdentity from "./FacilitatorIdentity.ts"
import * as HttpTracing from "./HttpTracing.ts"
import LiveHub from "./LiveHub.ts"
import { LiveEndpointsLayer } from "./LiveUpdates.ts"
import * as OtlpConfig from "./OtlpConfig.ts"
import * as ParticipantIdentity from "./ParticipantIdentity.ts"
import * as Telemetry from "./Telemetry.ts"
import { WebSockets } from "./WebSockets.ts"
import * as WorkshopConfig from "./WorkshopConfig.ts"
import {
  LIVE_FIRST_MESSAGE_HEADER,
  LIVE_HUB_LOCATION_HINT,
  LIVE_HUB_NAME,
  LIVE_TAGS_HEADER,
  WorkshopChangesQueue,
  WorkshopDb
} from "./WorkshopInfra.ts"
import * as WorkshopRoom from "./WorkshopRoom.ts"

export default class Worker extends Cloudflare.Worker<Worker>()(
  "Worker",
  Effect.gen(function* () {
    return {
      main: import.meta.url,
      domain: WORKSHOP_DOMAIN,
      env: {
        // True only under `alchemy dev`, where it turns on the stand-in Facilitator identity.
        ALCHEMY_DEV: Alchemy.ALCHEMY_DEV,
        // `OTEL_EXPORTER_OTLP_ENDPOINT` (and headers) only when configured or the local stack runs:
        // unbound means no telemetry export and no OTLP proxy.
        ...(yield* OtlpConfig.envBindings),
        OTEL_SERVICE_NAME: Config.String("OTEL_SERVICE_NAME").pipe(Config.withDefault("workshop"))
      },
      assets: {
        directory: "./dist",
        notFoundHandling: "single-page-application" as const,
        runWorkerFirst: ["/api/*"],
        // Embeds sit in iframes on any site (a Slidev deck); every other page keeps default framing.
        headers: `${EMBED_PAGE_PREFIX}*\n  Content-Security-Policy: frame-ancestors *\n`
      }
    }
  }),
  Effect.gen(function* () {
    // Read in the Init phase, so Alchemy binds the secrets at deploy time.
    const config = yield* WorkshopConfig.config.pipe(Effect.orDie)
    const db = yield* WorkshopDb
    const d1 = yield* Cloudflare.D1.QueryDatabase(db)
    const changesQueue = yield* WorkshopChangesQueue
    const writeQueue = yield* Cloudflare.Queues.WriteQueue(changesQueue)
    const liveHubs = yield* LiveHub

    const hub = () => liveHubs.getByName(LIVE_HUB_NAME, { locationHint: LIVE_HUB_LOCATION_HINT })

    // Consume committed changes from the Queue and hand each batch to LiveHub over RPC.
    yield* Cloudflare.Queues.consumeQueueMessages<WorkshopRoom.WorkshopChange>(
      changesQueue,
      { batchSize: 100, maxWaitTime: "1 second" },
      (stream) =>
        Effect.gen(function* () {
          const messages = yield* Stream.runCollect(stream)
          if (messages.length === 0) return
          yield* hub().notify(messages.map((message) => message.body))
        })
    )

    const WorkerWebSocketsLayer = Layer.succeed(
      WebSockets,
      WebSockets.of({
        accept: Effect.fn("Worker.forwardUpgrade", { kind: "client" })(function* (tags, firstMessage) {
          const request = yield* HttpServerRequest.HttpServerRequest
          const traceparent = yield* Telemetry.currentTraceparent
          let headers = Headers.set(request.headers, LIVE_TAGS_HEADER, JSON.stringify(tags))
          headers = Headers.set(headers, LIVE_FIRST_MESSAGE_HEADER, firstMessage)
          if (traceparent !== undefined) {
            headers = Headers.set(headers, "traceparent", traceparent)
          }
          return yield* hub().fetch(request.modify({ headers })).pipe(Effect.orDie)
        }),
        list: Effect.fnUntraced(function* () {
          return []
        }),
        background: Effect.fnUntraced(function* () {})
      })
    )

    const ChangePublisherLayer = Layer.effectDiscard(
      Effect.gen(function* () {
        const room = yield* WorkshopRoom.WorkshopRoom
        yield* room.onChange((change) =>
          writeQueue.send(change).pipe(
            // Listeners run inside request handlers where Alchemy's RuntimeContext is active.
            // @effect-diagnostics-next-line strictEffectProvide:off
            Effect.provide(Alchemy.RuntimeContext.phantom),
            Effect.orDie
          )
        )
      })
    )

    // Built lazily on the first request (not during deploy/plan) so `WorkerConfigProvider()`
    // reads the real runtime bindings (e.g. `CLOUDFLARE_ACCESS_TEAM_DOMAIN` bound by
    // `protectFacilitatorPaths` after `Worker` is declared).
    const getHandleApi = yield* Effect.cached(
      Effect.gen(function* () {
        const env = yield* Cloudflare.WorkerConfigProvider()
        const appLayer = Layer.mergeAll(ApiLayer, LiveEndpointsLayer, ChangePublisherLayer).pipe(
          Layer.provide([
            WorkshopRoom.WorkshopRoomLayer,
            ParticipantIdentity.ParticipantIdentityLayer,
            EmbedKeys.EmbedKeysLayer
          ]),
          Layer.provide(WorkerWebSocketsLayer),
          Layer.provide(SQL.D1Layer(d1)),
          Layer.provide(FacilitatorIdentity.FacilitatorIdentityLayer.pipe(Layer.provide(ConfigProvider.layer(env)))),
          Layer.provide(Layer.succeed(WorkshopConfig.WorkshopConfig, config)),
          Layer.provide(Http.Platform)
        )
        const workerScope = yield* Scope.make()
        return yield* HttpRouter.toHttpEffect(appLayer).pipe(
          Scope.provide(workerScope),
          // HttpApi handlers run with the context they were built in over the
          // request's. Built lazily on the first fetch, the fiber carries that
          // request's HttpServerRequest, EventLifetime, and per-event OTLP
          // logger/tracer/span; build in an empty context so nothing from the
          // first request is captured onto later requests.
          Effect.updateContext((_: Context.Context<never>) => Context.empty())
        )
      })
    )

    return {
      fetch: Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest
        if (HttpTracing.isOtlpProxyRequest(request)) {
          return yield* relayOtlp(request)
        }
        // Strip internal upgrade headers so clients can never spoof verified LiveHub metadata.
        const sanitized = request.modify({
          headers: Headers.remove(Headers.remove(request.headers, LIVE_TAGS_HEADER), LIVE_FIRST_MESSAGE_HEADER)
        })
        const handleApi = yield* getHandleApi
        return yield* handleApi.pipe(Effect.provideService(HttpServerRequest.HttpServerRequest, sanitized))
      }).pipe(HttpTracing.tracedFromQuery)
    }
  }).pipe(
    // The init Effect is the Worker's entry point: Alchemy reads the per-event telemetry layer from here.
    // @effect-diagnostics-next-line strictEffectProvide:off
    Effect.provide(
      Layer.mergeAll(
        Alchemy.Telemetry.layer(HttpTracing.EventLayer),
        Cloudflare.D1.QueryDatabaseBinding,
        Cloudflare.Queues.WriteQueueBinding,
        Cloudflare.Queues.EventSourceLive
      )
    )
  )
) {}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/**
 * Relays a browser's OTLP post to the configured collector, and answers the
 * browser's status probe (`OTLP_PROXY_STATUS_PATH`), which gates its export.
 * Not traced (`HttpTracing.EventLayer`). With no collector configured, the
 * probe says so and posts are accepted and dropped.
 */
function relayOtlp(request: HttpServerRequest.HttpServerRequest) {
  return Effect.gen(function* () {
    if (request.url === OTLP_PROXY_STATUS_PATH && request.method === "GET") {
      const target = yield* OtlpConfig.OtlpTarget.pipe(Effect.orElseSucceed(() => Option.none()))
      const accepting = Option.isSome(target) && (yield* collectorAccepts(target.value))
      return HttpServerResponse.jsonUnsafe({ accepting }, { headers: { "cache-control": "no-store" } })
    }
    return yield* Alchemy.Telemetry.relay()
  }).pipe(Effect.provideServiceEffect(ConfigProvider.ConfigProvider, Cloudflare.WorkerConfigProvider()))
}

/** Whether the collector takes an empty trace export within two seconds. */
function collectorAccepts(target: OtlpConfig.OtlpTarget) {
  return Effect.gen(function* () {
    const client = (yield* HttpClient.HttpClient).pipe(HttpClient.filterStatusOk)
    yield* client.execute(
      HttpClientRequest.post(`${target.endpoint.replace(/\/$/, "")}/v1/traces`, {
        headers: OtlpConfig.headersOf(target)
      }).pipe(HttpClientRequest.bodyJsonUnsafe({ resourceSpans: [] }))
    )
    return true
  }).pipe(
    Effect.timeout("2 seconds"),
    Effect.orElseSucceed(() => false)
  )
}
