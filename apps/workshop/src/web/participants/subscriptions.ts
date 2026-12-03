import { Subscription } from "effect/ui"
import { Clock, Schedule, Stream } from "effect"
import { Message, ParticipantsPageDef } from "./definition.ts"

/** How often the clock ticks, so "Last active" times stay current while the page is open. */
const CLOCK_INTERVAL = "30 seconds"

export const subscriptions = ParticipantsPageDef.subscriptions(() => [
  Subscription.make(
    "clock",
    Stream.fromEffectSchedule(Clock.currentTimeMillis, Schedule.spaced(CLOCK_INTERVAL)).pipe(
      Stream.map((now) => Message.TickedClock({ now }))
    )
  )
])
