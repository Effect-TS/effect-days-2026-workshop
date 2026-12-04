import type { PollId, PollNotFound, ResultsSnapshot } from "@workshop/domain"
import { Context, type Duration, type Effect } from "effect"
import type { ResultsDeliveryFailed } from "./ResultsSink.ts"

/**
 * Runs a Timed Poll from start to finish: activate the Poll, wait for the time
 * limit, close it, take the final results and deliver them to the ResultsSink.
 */
export interface PollTimerShape {
  readonly run: (input: {
    readonly pollId: PollId
    readonly duration: Duration.Input
  }) => Effect.Effect<
    ResultsSnapshot,
    PollNotFound | ResultsDeliveryFailed
  >
}

export class PollTimer extends Context.Service<
  PollTimer,
  PollTimerShape
>()("workshop/PollTimer") {}

// Exercise 1, step 1: export `layer`, the live Layer<PollTimer>.
//
// - Resolve WorkshopRoom and ResultsSink in the layer constructor, so `run`
//   requires nothing: they belong in the layer's requirements, not run's.
// - `run`: activatePoll, sleep for the duration, closePoll, getResults, then
//   deliver the snapshot, retrying a failed delivery a few times.
// - Wrap `run` in Effect.fn("PollTimer.run") so every run is a span.
//
// test/PollTimer.test.ts uses PollTimer.layer, so `pnpm check` fails until it
// exists.
