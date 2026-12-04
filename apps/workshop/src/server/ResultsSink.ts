import type { ResultsSnapshot } from "@workshop/domain"
import { Context, type Effect, Schema } from "effect"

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

// Exercise 1, step 2: export `layerLogger`, a Layer<ResultsSink> that
// "delivers" the results by logging them. Nothing is sent or stored anywhere:
// it's the sink you run until a real one exists.
//
// - `deliver` logs one line with Effect.log, so it goes to whichever Loggers
//   are configured: the console by default, and the local telemetry backend
//   under `pnpm dev`. Don't call console.log directly.
// - The line has the Poll's id and question, the count for each option
//   (`snapshot.options`) and the total.
// - It has nothing that can fail, so it never returns ResultsDeliveryFailed.
// - Wrap `deliver` in Effect.fn("ResultsSink.deliver") so each delivery is a
//   span, like PollTimer.run.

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
