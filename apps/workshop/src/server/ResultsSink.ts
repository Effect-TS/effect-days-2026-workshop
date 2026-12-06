import { ResultsSnapshot } from "@workshop/domain"
import * as Alchemy from "alchemy"
import {
  Config,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schema
} from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"

/** The sink could not take the snapshot. Retrying may help. */
export class ResultsDeliveryFailed extends Schema.TaggedError<
  ResultsDeliveryFailed,
  { readonly brand: unique symbol }
>()("ResultsDeliveryFailed", {
  pollId: Schema.Int,
  cause: Schema.Defect()
}) {}

/** Options for one delivery. */
export interface DeliverOptions {
  /**
   * The same for every attempt at one delivery, so a receiver can drop a
   * retry of a delivery it already stored. `layerWebHook` sends it as the
   * `Idempotency-Key` header.
   */
  readonly idempotencyKey: string
}

/** Where a Timed Poll sends its final results once the Poll closes. */
export interface ResultsSinkShape {
  readonly deliver: (
    snapshot: ResultsSnapshot,
    options?: DeliverOptions
  ) => Effect.Effect<void, ResultsDeliveryFailed>
}

export class ResultsSink extends Context.Service<
  ResultsSink,
  ResultsSinkShape
>()("workshop/ResultsSink") {}

/** One line describing a snapshot, for logs. */
export const describe = (snapshot: ResultsSnapshot): string => {
  const counts = snapshot.options
    .map((option) => `${option.label}: ${option.count ?? 0}`)
    .join(", ")
  return `Poll ${snapshot.pollId} "${snapshot.question}": ${counts} (total ${snapshot.total})`
}

/**
 * A ResultsSink that logs the results instead of sending them anywhere: the
 * sink to run until a real one exists. Effect.log writes to the configured
 * Loggers, so the line shows up on the console and in local telemetry.
 */
export const layerLogger = Layer.succeed(
  ResultsSink,
  ResultsSink.of({
    deliver: Effect.fn("ResultsSink.deliver")(function*(snapshot) {
      yield* Effect.log(describe(snapshot))
    })
  })
)

/** How long one delivery attempt may take. PollTimer retries after that. */
export const DELIVERY_TIMEOUT = Duration.seconds(1)

/** The header `layerWebHook` sends the delivery's idempotency key in. */
export const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key"

/** The dev receiver, `POST /api/dev/webhook` on the app itself. */
export const DEV_WEBHOOK_URL = "http://localhost:1337/api/dev/webhook"

/**
 * Where `layerWebHook` posts. Under `alchemy dev` it defaults to the dev
 * receiver. Deployed, it is unset unless configured, and the Timed Poll logs
 * its results with `layerLogger` instead (see `layerFromUrl`).
 */
export const webhookUrl: Config.Config<Option.Option<string>> = Alchemy
  .ALCHEMY_DEV.pipe(
    Config.flatMap((dev) =>
      dev
        ? Config.String("RESULTS_WEBHOOK_URL").pipe(
          Config.withDefault(DEV_WEBHOOK_URL),
          Config.map(Option.some)
        )
        : Config.option(Config.String("RESULTS_WEBHOOK_URL"))
    )
  )

/**
 * A ResultsSink that POSTs the snapshot as JSON to `url`, with the delivery's
 * idempotency key, when it has one, in the `Idempotency-Key` header. A failed
 * status, a transport error or a timed-out attempt becomes
 * ResultsDeliveryFailed.
 *
 * Trace propagation stays on: the dev receiver is part of this app, so its
 * spans belong in the delivery's trace, and `traceparent` puts them there. A
 * sink for a service we don't own (Slack, say) would turn it off rather than
 * hand our trace ids to a third party: `Tracer.DisablePropagation` drops the
 * client span and the header, and `HttpClient.TracerPropagationEnabled` set to
 * false keeps the span and drops only the header.
 */
export const layerWebHook = (url: string) =>
  Layer.effect(
    ResultsSink,
    Effect.gen(function*() {
      const client = (yield* HttpClient.HttpClient).pipe(
        HttpClient.filterStatusOk,
        HttpClient.timeout(DELIVERY_TIMEOUT)
      )
      const encode = HttpClientRequest.schemaBodyJson(ResultsSnapshot)

      return ResultsSink.of({
        deliver: Effect.fn("ResultsSink.deliver")(function*(snapshot, options) {
          const request = HttpClientRequest.post(url, {
            headers: options === undefined
              ? {}
              : { [IDEMPOTENCY_KEY_HEADER]: options.idempotencyKey }
          })
          yield* encode(request, snapshot).pipe(
            Effect.flatMap(client.execute),
            Effect.mapError((cause) =>
              new ResultsDeliveryFailed({ pollId: snapshot.pollId, cause })
            )
          )
        })
      })
    })
  )

/** `layerWebHook` when a URL is configured, otherwise `layerLogger`. */
export const layerFromUrl = (
  url: Option.Option<string>
): Layer.Layer<ResultsSink, never, HttpClient.HttpClient> =>
  Option.match(url, {
    onNone: () => layerLogger,
    onSome: layerWebHook
  })
