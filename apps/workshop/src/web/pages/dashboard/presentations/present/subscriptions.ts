import { clockTicks } from "#services"
import { Option, Stream } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Subscription } from "effect/ui"
import { HtmlSubscription } from "effect/ui/html"
import { PresenterPageDef, PresenterPageMessage } from "./definition.ts"

// The clock runs only while the Active Poll has a timer.
const clock = Subscription.make(
  "clock",
  clockTicks.pipe(
    Stream.map((now) => PresenterPageMessage.TickedClock({ now }))
  )
)

export const subscriptions = PresenterPageDef.subscriptions(({ queries }) => [
  ...(Option.flatten(AsyncResult.value(queries.presenter)).pipe(
      Option.exists((snapshot) => snapshot.activePoll?.timer != null)
    )
    ? [clock]
    : []),
  HtmlSubscription.shortcuts([
    { key: "ArrowRight", message: PresenterPageMessage.PressedNext() },
    { key: "PageDown", message: PresenterPageMessage.PressedNext() },
    { key: "ArrowLeft", message: PresenterPageMessage.PressedPrevious() },
    { key: "PageUp", message: PresenterPageMessage.PressedPrevious() },
    { key: "j", message: PresenterPageMessage.PressedClose() },
    { key: "r", message: PresenterPageMessage.PressedReveal() },
    { key: "f", message: PresenterPageMessage.PressedFullScreen() },
    { key: "t", message: PresenterPageMessage.PressedToggleTheme() }
  ])
])
