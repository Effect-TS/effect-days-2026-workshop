import { Clock, Schedule, Stream } from "effect"
import { Subscription } from "effect/ui"
import { ParticipantsPageDef, ParticipantsPageMessage } from "./definition.ts"

/** How often the clock ticks, so "Last active" times stay current while the page is open. */
const CLOCK_INTERVAL = "5 seconds"

export const subscriptions = ParticipantsPageDef.subscriptions(() => [
  Subscription.make(
    "clock",
    Stream.fromEffectSchedule(
      Clock.currentTimeMillis,
      Schedule.spaced(CLOCK_INTERVAL)
    ).pipe(
      Stream.map((now) => ParticipantsPageMessage.TickedClock({ now }))
    )
  )
])
