import { clockTicks } from "#services"
import { Option, Stream } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Subscription } from "effect/ui"
import {
  joinedSnapshot,
  ParticipantPageDef,
  ParticipantPageMessage
} from "./definition.ts"

// The clock runs only while the Active Poll has a timer.
export const subscriptions = ParticipantPageDef.subscriptions((
  { queries }
) => {
  const timing = AsyncResult.value(queries.participant).pipe(
    Option.flatMap(joinedSnapshot),
    Option.exists((snapshot) => snapshot.activePoll?.timer != null)
  )

  return timing
    ? [
      Subscription.make(
        "clock",
        clockTicks.pipe(
          Stream.map((now) => ParticipantPageMessage.TickedClock({ now }))
        )
      )
    ]
    : []
})
