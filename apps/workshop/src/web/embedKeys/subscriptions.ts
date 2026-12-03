import { Subscription } from "effect/ui"
import { Clock, Schedule, Stream } from "effect"
import { EmbedKeysPageDef, Message } from "./definition.ts"

/** How often the clock ticks, so a key that expires while the page is open shows as expired. */
const CLOCK_INTERVAL = "30 seconds"

export const subscriptions = EmbedKeysPageDef.subscriptions(() => [
  Subscription.make(
    "clock",
    Stream.fromEffectSchedule(Clock.currentTimeMillis, Schedule.spaced(CLOCK_INTERVAL)).pipe(
      Stream.map((now) => Message.TickedClock({ now }))
    )
  )
])
