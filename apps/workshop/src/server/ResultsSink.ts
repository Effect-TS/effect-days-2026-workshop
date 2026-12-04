import type { ResultsSnapshot } from "@workshop/domain"
import { Context, Effect, Layer, Schema } from "effect"

/** The sink could not take the snapshot. Retrying may help. */
export class ResultsDeliveryFailed extends Schema.TaggedError<
  ResultsDeliveryFailed,
  { readonly brand: unique symbol }
>()("ResultsDeliveryFailed", {
  pollId: Schema.Int,
  cause: Schema.Defect()
}) {}

/** Where a Timed Poll sends its final results once the Poll closes. */
export interface ResultsSinkShape {
  readonly deliver: (
    snapshot: ResultsSnapshot
  ) => Effect.Effect<void, ResultsDeliveryFailed>
}

export class ResultsSink extends Context.Service<
  ResultsSink,
  ResultsSinkShape
>()("workshop/ResultsSink") {}

/**
 * A ResultsSink that logs the results instead of sending them anywhere: the
 * sink to run until a real one exists. Effect.log writes to the configured
 * Loggers, so the line shows up on the console and in local telemetry.
 */
export const layerLogger = Layer.succeed(
  ResultsSink,
  ResultsSink.of({
    deliver: Effect.fn("ResultsSink.deliver")(function*(snapshot) {
      const counts = snapshot.options
        .map((option) => `${option.label}: ${option.count ?? 0}`)
        .join(", ")
      yield* Effect.log(
        `Poll ${snapshot.pollId} "${snapshot.question}": ${counts} (total ${snapshot.total})`
      )
    })
  })
)

// Bonus (design, no code required): how would you build `layerWebHook`, a
// ResultsSink that POSTs the results to a webhook?
//
// - Different targets (Slack, Discord, a generic URL) want different payloads.
//   Would you put a WebHook service behind the sink, with one layer per target,
//   or choose some other architecture?
// - Where do the URL and any secret come from, and what happens when they're
//   missing?
// - Which HTTP failures become ResultsDeliveryFailed, and which are worth
//   retrying?
// - How would you test it without a network?
