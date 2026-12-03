/**
 * Exports the browser's traces, logs and metrics as OTLP/JSON through the
 * Worker's same-origin OTLP proxy (`/api/otlp`), as service `workshop-web`.
 * Only the dev build loads this module (`main.ts`).
 *
 * - Export is gated on the proxy accepting it, and the app never waits for
 *   that. A background probe asks the proxy (`OTLP_PROXY_STATUS_PATH`, always
 *   200), retrying with a capped backoff (1 second up to 30), so a page
 *   opened before the local stack is ready starts exporting once it is. While the gate is shut,
 *   batches are dropped without a request. A failed export shuts it again and
 *   restarts the probe. Each change logs one line; nothing else is logged.
 * - Flushes when the page is hidden or unloaded. Requests sent while the page
 *   is hidden use `keepalive`, so they outlive the page.
 * - Client spans record `REDACTED` for the Join Code's `code` query parameter.
 * - Each page load is its own `service.instance.id`, so the metric series of
 *   open pages stay apart (Prometheus makes it a label).
 */
import { OTLP_PROXY_PREFIX, OTLP_PROXY_STATUS_PATH } from "@workshop/domain"
import { Duration, Effect, Latch, Layer, Predicate, Schedule } from "effect"
import { SecureRandom } from "effect/crypto"
import {
  FetchHttpClient,
  HttpClient,
  type HttpClientError,
  type HttpClientRequest,
  HttpClientResponse,
  UrlParams
} from "effect/http"
import { Otlp, OtlpExporter } from "effect/observability"
import { redactedUrlParams } from "./Spans.ts"

export const TelemetryLayer: Layer.Layer<never> = Layer.unwrap(
  Effect.sync(() => {
    const baseUrl = `${location.origin}${OTLP_PROXY_PREFIX}`
    const otlp = Otlp.layerJson({
      baseUrl,
      resource: {
        serviceName: "workshop-web",
        attributes: {
          "service.namespace": "workshop",
          "deployment.environment.name": "development",
          "service.instance.id": SecureRandom.uuidV4Unsafe()
        }
      }
    })
    return Layer.mergeAll(FlushOnPageHideLayer, RedactJoinCodeLayer).pipe(
      Layer.provideMerge(otlp),
      Layer.provide(exportGateLayer(baseUrl)),
      Layer.provide(KeepaliveWhenHiddenLayer)
    )
  })
).pipe(Layer.provide(FetchHttpClient.layer))

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** Drains every signal's buffer when the page is hidden (tab switch, phone lock) or unloaded. */
const FlushOnPageHideLayer = Layer.effectDiscard(
  Effect.gen(function*() {
    const flusher = yield* OtlpExporter.Flusher
    const runFork = Effect.runForkWith(yield* Effect.context())
    const flush = () => {
      runFork(flusher.flush)
    }
    const flushIfHidden = () => {
      if (document.visibilityState === "hidden") flush()
    }
    yield* Effect.acquireRelease(
      Effect.sync(() => {
        document.addEventListener("visibilitychange", flushIfHidden)
        window.addEventListener("pagehide", flush)
      }),
      () =>
        Effect.sync(() => {
          document.removeEventListener("visibilitychange", flushIfHidden)
          window.removeEventListener("pagehide", flush)
        })
    )
  })
)

/**
 * The exporter's client: `fetch` with `keepalive` while the page is hidden, so
 * the flush on hide still arrives when the page goes away. Browsers cap
 * keepalive bodies at 64 KiB; a bigger batch fails and is dropped.
 */
const KeepaliveWhenHiddenLayer = Layer.effect(
  HttpClient.HttpClient,
  Effect.gen(function*() {
    const client = yield* HttpClient.HttpClient

    return HttpClient.transform(
      client,
      (response) =>
        Effect.suspend(() =>
          document.visibilityState === "hidden"
            ? Effect.provideService(response, FetchHttpClient.RequestInit, {
              keepalive: true
            })
            : response
        )
    )
  })
)

/** Records `REDACTED` for the Join Code in the `url.full` and `url.query` of client spans. */
const RedactJoinCodeLayer = Layer.succeed(
  UrlParams.CurrentRedactedNames,
  redactedUrlParams()
)

/**
 * The exporters' client, gated on the proxy accepting exports (see the
 * module docs). Shut, it answers 204 without sending, so the exporters
 * neither retry nor warn. The probe runs in the layer's scope.
 */
const exportGateLayer = (baseUrl: string) =>
  Layer.effect(
    HttpClient.HttpClient,
    Effect.gen(function*() {
      const client = yield* HttpClient.HttpClient
      let open = false
      const reopen = yield* Latch.make(true)
      const shut = Effect.fnUntraced(function*(reason: string) {
        if (!open) return
        open = false
        yield* Effect.logInfo(
          `Telemetry export is off: ${reason}. Retrying in the background.`
        )
        yield* reopen.open
      })
      // Waits for a shut gate, then probes until the proxy accepts, and again after every shut.
      yield* Effect.gen(function*() {
        yield* reopen.await
        yield* reopen.close
        yield* acceptsExports(client).pipe(
          Effect.flatMap((
            accepted
          ) => (accepted ? Effect.void : Effect.fail("not yet"))),
          Effect.retry(probeSchedule)
        )
        open = true
        yield* Effect.logInfo(`Telemetry export is on: ${baseUrl}`)
      }).pipe(Effect.forever, Effect.forkScoped)
      const gate = (
        response: Effect.Effect<
          HttpClientResponse.HttpClientResponse,
          HttpClientError.HttpClientError
        >,
        request: HttpClientRequest.HttpClientRequest
      ): Effect.Effect<HttpClientResponse.HttpClientResponse> =>
        open
          ? response.pipe(
            Effect.filterOrElse(
              (res) => res.status >= 200 && res.status < 300,
              (res) =>
                Effect.as(
                  shut(`the proxy answered ${res.status}`),
                  dropped(request)
                )
            ),
            Effect.catch(() =>
              Effect.as(shut(`${baseUrl} is unreachable`), dropped(request))
            )
          )
          : Effect.succeed(dropped(request))
      return HttpClient.transform(client, gate)
    })
  )

/** 1, 2, 4 ... seconds between probes, at most 30. */
const probeSchedule = Schedule.exponential(Duration.seconds(1)).pipe(
  Schedule.modifyDelay(({ duration }) =>
    Effect.succeed(Duration.min(duration, Duration.seconds(30)))
  )
)

/** The answer for a batch the gate drops. */
const dropped = (request: HttpClientRequest.HttpClientRequest) =>
  HttpClientResponse.fromWeb(request, new Response(null, { status: 204 }))

/** Whether the proxy has a collector that takes exports (`OTLP_PROXY_STATUS_PATH`). Never traced. */
function acceptsExports(client: HttpClient.HttpClient): Effect.Effect<boolean> {
  return client
    .pipe(HttpClient.filterStatusOk)
    .get(OTLP_PROXY_STATUS_PATH)
    .pipe(
      Effect.flatMap((response) => response.json),
      Effect.map((body) =>
        Predicate.hasProperty(body, "accepting") && body.accepting === true
      ),
      Effect.timeout("5 seconds"),
      Effect.orElseSucceed(() => false),
      Effect.withTracerEnabled(false)
    )
}
