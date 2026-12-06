import type { PollId, PollNotFound, ResultsSnapshot } from "@workshop/domain"
import { Clock, Context, Duration, Effect, Layer, Option } from "effect"
import { WorkflowEngine } from "effect/workflow"
import type { ResultsDeliveryFailed } from "./ResultsSink.ts"
import * as Telemetry from "./Telemetry.ts"
import { TimedPoll } from "./TimedPoll.ts"

/**
 * Runs a Timed Poll from start to finish: activate the Poll, wait for the time
 * limit, close it, take the final results and deliver them to the ResultsSink.
 * The steps are the TimedPoll Workflow's, run on the WorkflowEngine.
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

export const make = Effect.gen(function*() {
  const engine = yield* WorkflowEngine.WorkflowEngine

  // The run outlives the request that starts it, so it is a trace of its own,
  // linked back to that request rather than hanging off it.
  const run = Effect.fnUntraced(function*(input: {
    readonly pollId: PollId
    readonly duration: Duration.Input
  }) {
    const maybeCaller = yield* Effect.option(Effect.currentSpan)

    return yield* TimedPoll.execute({
      pollId: input.pollId,
      duration: Duration.fromInputUnsafe(input.duration),
      startedAt: yield* Clock.currentTimeMillis
    }).pipe(
      Effect.provideService(WorkflowEngine.WorkflowEngine, engine),
      Effect.withSpan("PollTimer.run", {
        root: true,
        links: Option.toArray(maybeCaller).map((span) => ({
          span,
          attributes: {}
        })),
        attributes: { [Telemetry.Attr.pollId]: input.pollId }
      }),
      Telemetry.detached
    )
  })

  return PollTimer.of({ run })
})

export const layer = Layer.effect(PollTimer, make)
