import type { PollId, PollNotFound, ResultsSnapshot } from "@workshop/domain"
import { Context, type Duration, Effect, Layer, Schedule } from "effect"
import { type ResultsDeliveryFailed, ResultsSink } from "./ResultsSink.ts"
import * as Telemetry from "./Telemetry.ts"
import { WorkshopRoom } from "./WorkshopRoom.ts"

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

export const make = Effect.gen(function*() {
  const room = yield* WorkshopRoom
  const sink = yield* ResultsSink

  const run = Effect.fn("PollTimer.run")(function*(input: {
    readonly pollId: PollId
    readonly duration: Duration.Input
  }) {
    yield* Effect.annotateCurrentSpan(Telemetry.Attr.pollId, input.pollId)

    yield* room.activatePoll(input.pollId)
    yield* Effect.sleep(input.duration)
    yield* room.closePoll(input.pollId)

    const snapshot = yield* room.getResults(input.pollId)
    yield* sink.deliver(snapshot).pipe(
      Effect.retry({ schedule: Schedule.exponential("1 second"), times: 3 })
    )
    return snapshot
  })

  return PollTimer.of({ run })
})

export const layer = Layer.effect(PollTimer, make)
