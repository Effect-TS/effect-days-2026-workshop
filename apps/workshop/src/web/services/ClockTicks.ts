import { Clock, Schedule, Stream } from "effect"

// Twice a second, so a countdown never skips or repeats a second for long.
const TICK = "500 millis"

/** The current time now, then every tick, for countdowns to follow. */
export const clockTicks: Stream.Stream<number> = Stream.fromEffectSchedule(
  Clock.currentTimeMillis,
  Schedule.spaced(TICK)
)
