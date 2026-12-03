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
          // One per page load, so the metric series of open pages stay apart.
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
 * `keepalive` lets the flush on hide outlive the page. Browsers cap
 * keepalive bodies at 64 KiB, so a bigger batch fails and is dropped.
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

const RedactJoinCodeLayer = Layer.succeed(
  UrlParams.CurrentRedactedNames,
  redactedUrlParams()
)

/**
 * Shut, the gate answers 204 without sending, so the exporters neither
 * retry nor warn.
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

const probeSchedule = Schedule.exponential(Duration.seconds(1)).pipe(
  Schedule.modifyDelay(({ duration }) =>
    Effect.succeed(Duration.min(duration, Duration.seconds(30)))
  )
)

const dropped = (request: HttpClientRequest.HttpClientRequest) =>
  HttpClientResponse.fromWeb(request, new Response(null, { status: 204 }))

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
