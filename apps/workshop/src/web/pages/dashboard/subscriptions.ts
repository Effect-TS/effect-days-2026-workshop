import { liveTimer } from "#domain"
import { clockTicks } from "#services"
import { Array, Option, Stream } from "effect"
import { Subscription } from "effect/ui"
import {
  DashboardPageDef,
  DashboardPageMessage,
  latestSnapshot,
  showing
} from "./definition.ts"

// The clock runs only while a Poll in the shown Presentation has a timer.
export const subscriptions = DashboardPageDef.subscriptions((
  { props, queries }
) => {
  const live = {
    maybePresenter: latestSnapshot(queries.presenter),
    maybeInspected: latestSnapshot(queries.inspected)
  }
  const timing = Option.exists(
    showing(queries.presentations, props.route),
    (presentation) =>
      Array.some(presentation.polls, (poll) => liveTimer(poll, live) !== null)
  )

  return timing
    ? [
      Subscription.make(
        "clock",
        clockTicks.pipe(
          Stream.map((now) => DashboardPageMessage.TickedClock({ now }))
        )
      )
    ]
    : []
})
