import type { PollId, PollNotFound, ResultsSnapshot } from "@workshop/domain"
import {
  Clock,
  Context,
  type Duration,
  Effect,
  Layer,
  Option,
  Ref,
  Schedule
} from "effect"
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

  // One attempt, timed. The histogram sees every attempt, failed ones too.
  const attempt = Effect.fnUntraced(function*(snapshot: ResultsSnapshot) {
    const startedAt = yield* Clock.currentTimeMillis
    yield* sink.deliver(snapshot).pipe(
      Effect.ensuring(
        Effect.flatMap(Clock.currentTimeMillis, (endedAt) =>
          Telemetry.record(
            Telemetry.timedPollDeliveryDuration,
            endedAt - startedAt
          ))
      )
    )
  })

  // One outcome per run: ok on the first attempt, retried when a later
  // attempt succeeded, failed when every attempt failed.
  const deliver = Effect.fnUntraced(function*(snapshot: ResultsSnapshot) {
    const attempts = yield* Ref.make(0)
    const countOutcome = (outcome: Telemetry.DeliveryOutcome) =>
      Telemetry.count(Telemetry.timedPollDeliveries, { outcome })

    yield* Ref.update(attempts, (n) => n + 1).pipe(
      Effect.andThen(attempt(snapshot)),
      Effect.retry({ schedule: Schedule.exponential("1 second"), times: 3 }),
      Effect.tapError(() => countOutcome("failed")),
      Effect.tap(() =>
        Effect.flatMap(
          Ref.get(attempts),
          (n) => countOutcome(n === 1 ? "ok" : "retried")
        )
      )
    )
  })

  const steps = Effect.fnUntraced(function*(input: {
    readonly pollId: PollId
    readonly duration: Duration.Input
  }) {
    yield* Telemetry.count(Telemetry.timedPollsStarted)

    yield* room.activatePoll(input.pollId)
    yield* Effect.sleep(input.duration)
    yield* room.closePoll(input.pollId)

    const snapshot = yield* room.getResults(input.pollId)
    yield* deliver(snapshot)

    yield* Telemetry.count(Telemetry.timedPollsClosed)
    return snapshot
  }, Effect.tapError(() => Telemetry.count(Telemetry.timedPollsFailed)))

  // The run outlives the request that starts it, so it is a trace of its own,
  // linked back to that request rather than hanging off it.
  const run = Effect.fnUntraced(function*(input: {
    readonly pollId: PollId
    readonly duration: Duration.Input
  }) {
    const maybeCaller = yield* Effect.option(Effect.currentSpan)

    return yield* steps(input).pipe(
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
