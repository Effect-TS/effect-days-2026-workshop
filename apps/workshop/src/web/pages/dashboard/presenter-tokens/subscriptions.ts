import { Clock, Schedule, Stream } from "effect"
import { Subscription } from "effect/ui"
import {
  PresenterTokensPageDef,
  PresenterTokensPageMessage
} from "./definition.ts"

const CLOCK_INTERVAL = "30 seconds"

export const subscriptions = PresenterTokensPageDef.subscriptions(() => [
  Subscription.make(
    "clock",
    Stream.fromEffectSchedule(
      Clock.currentTimeMillis,
      Schedule.spaced(CLOCK_INTERVAL)
    ).pipe(
      Stream.map((now) => PresenterTokensPageMessage.TickedClock({ now }))
    )
  )
])
