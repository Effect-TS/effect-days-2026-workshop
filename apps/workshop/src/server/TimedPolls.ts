import type { PollId, PollNotFound } from "@workshop/domain"
import { Context, Duration, Effect, FiberSet, Layer } from "effect"
import { PollTimer } from "./PollTimer.ts"
import * as Telemetry from "./Telemetry.ts"
import { WorkshopRoom } from "./WorkshopRoom.ts"

/**
 * Starts Timed Polls in the background: the request that starts one returns
 * at once, and `PollTimer.run` carries on after it.
 */
export class TimedPolls extends Context.Service<
  TimedPolls,
  {
    readonly start: (input: {
      readonly pollId: PollId
      readonly seconds: number
    }) => Effect.Effect<void, PollNotFound>
    /**
     * Drops every running timer, as an evicted Durable Object does. Only the
     * dev route `POST /api/dev/evict` calls it.
     */
    readonly evict: Effect.Effect<void>
  }
>()("workshop/TimedPolls") {}

export interface TimedPollsOptions {
  readonly room: WorkshopRoom["Service"]
  readonly timer: PollTimer["Service"]
  // Keeps the request's event, and its telemetry exporters, open until the
  // run finishes.
  readonly schedule: (effect: Effect.Effect<void>) => Effect.Effect<void>
  readonly evict: Effect.Effect<void>
}

export const make = (
  { room, timer, schedule, evict }: TimedPollsOptions
): TimedPolls["Service"] =>
  TimedPolls.of({
    start: Effect.fn("TimedPolls.start")(function*({ pollId, seconds }) {
      yield* Effect.annotateCurrentSpan({
        [Telemetry.Attr.pollId]: pollId,
        [Telemetry.Attr.timedPollSeconds]: seconds
      })
      // A missing Poll is the caller's 404, not a run that fails later.
      yield* room.getResults(pollId)
      yield* schedule(
        timer.run({ pollId, duration: Duration.seconds(seconds) }).pipe(
          Effect.asVoid,
          Effect.catch((error) => Effect.logError("Timed Poll failed", error))
        )
      )
    }),
    evict
  })

/** Runs timers in this process, for tests: the Durable Object has its own. */
export const TimedPollsLayer = Layer.effect(
  TimedPolls,
  Effect.gen(function*() {
    const room = yield* WorkshopRoom
    const timer = yield* PollTimer
    const running = yield* FiberSet.make()

    return make({
      room,
      timer,
      schedule: (effect) => Effect.asVoid(FiberSet.run(running, effect)),
      evict: FiberSet.clear(running)
    })
  })
)
