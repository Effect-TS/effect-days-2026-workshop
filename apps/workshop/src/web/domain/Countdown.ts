import type { RunningTimer } from "@workshop/domain"

/** The time limits a Facilitator can pick, in seconds. */
export const TIMER_PRESETS: ReadonlyArray<number> = [30, 60, 120, 300]

export const DEFAULT_TIMER_SECONDS = 60

/** In the last stretch, countdowns turn amber. */
export const URGENT_SECONDS = 10

export interface Countdown {
  /** Rounded up, so it shows 0:00 only once time is up. */
  readonly secondsLeft: number
  /** From 1 when the timer starts to 0 when it runs out. */
  readonly fraction: number
  readonly urgent: boolean
  readonly over: boolean
}

export const countdown = (timer: RunningTimer, now: number): Countdown => {
  const millisLeft = Math.max(0, timer.closesAt - now)
  const secondsLeft = Math.ceil(millisLeft / 1000)

  return {
    secondsLeft,
    fraction: Math.min(1, millisLeft / (timer.seconds * 1000)),
    urgent: secondsLeft <= URGENT_SECONDS,
    over: millisLeft === 0
  }
}

/** `m:ss`, as `1:05`. */
export const clockLabel = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`

/** A time limit as a short preset label, as `30s` or `2m`. */
export const presetLabel = (seconds: number): string =>
  seconds % 60 === 0 ? `${seconds / 60}m` : `${seconds}s`
