import type { PollId, PollNotFound } from "@workshop/domain"
import {
  Clock,
  Context,
  Duration,
  Effect,
  FiberSet,
  Layer,
  Scope,
  ScopedRef
} from "effect"
import type { SqlClient } from "effect/sql"
import { PollTimer } from "./PollTimer.ts"
import type { ResultsSink } from "./ResultsSink.ts"
import * as Telemetry from "./Telemetry.ts"
import { WorkshopRoom } from "./WorkshopRoom.ts"

/**
 * Starts Timed Polls in the background: the request that starts one returns
 * at once, and `PollTimer.run` carries on after it. Starting a Poll whose
 * timer is already running does nothing.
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
      const results = yield* room.getResults(pollId)
      // A second click on Start joins the timer that's already running.
      if (
        results.status === "active" && results.timer !== null &&
        results.timer.closesAt > (yield* Clock.currentTimeMillis)
      ) {
        return
      }
      yield* schedule(
        timer.run({ pollId, duration: Duration.seconds(seconds) }).pipe(
          Effect.asVoid,
          Effect.catch((error) => Effect.logError("Timed Poll failed", error))
        )
      )
    }),
    evict
  })

/**
 * Runs timers in this process, for tests: the Durable Object has its own.
 * `timers` builds the PollTimer and everything it runs on, including the
 * workflow engine, which may keep its journal in SQL. Evicting drops the
 * running timers and everything `timers` built, as an evicted Durable Object
 * loses its memory, then builds them afresh for the next start.
 */
export const TimedPollsLayer = <E>(
  timers: Layer.Layer<
    PollTimer,
    E,
    WorkshopRoom | ResultsSink | SqlClient.SqlClient
  >
) =>
  Layer.effect(
    TimedPolls,
    Effect.gen(function*() {
      const room = yield* WorkshopRoom
      // Leave out this layer's Scope, so each build lives in the ScopedRef's.
      const context = Context.omit(Scope.Scope)(
        yield* Effect.context<
          WorkshopRoom | ResultsSink | SqlClient.SqlClient
        >()
      )
      const build = Layer.build(timers).pipe(Effect.provideContext(context))
      const instance = yield* ScopedRef.fromAcquire(build)
      const running = yield* FiberSet.make()

      return make({
        room,
        timer: PollTimer.of({
          run: Effect.fnUntraced(function*(input) {
            const services = yield* ScopedRef.get(instance)
            return yield* Context.get(services, PollTimer).run(input)
          })
        }),
        schedule: (effect) => Effect.asVoid(FiberSet.run(running, effect)),
        evict: FiberSet.clear(running).pipe(
          Effect.andThen(ScopedRef.set(instance, build)),
          Effect.orDie
        )
      })
    })
  )
