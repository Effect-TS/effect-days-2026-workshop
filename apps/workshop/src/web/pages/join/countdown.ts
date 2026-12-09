import { icon } from "#components"
import { clockLabel, type Countdown, countdown } from "#domain"
import type { ParticipantPoll } from "@workshop/domain"
import { Option } from "effect"
import { ParticipantPageDef, type ParticipantPageModel } from "./definition.ts"

/**
 * The countdown for a Timed Poll, or none for a Poll without a timer. Before
 * the first tick it shows the full time limit.
 */
export const pollCountdown = (
  poll: ParticipantPoll,
  model: ParticipantPageModel
): Option.Option<Countdown> =>
  Option.fromNullishOr(poll.timer).pipe(
    Option.map((timer) =>
      countdown(
        timer,
        Option.getOrElse(
          model.maybeNow,
          () => timer.closesAt - timer.seconds * 1000
        )
      )
    )
  )

/** Locked once time is up, a moment before the server closes the Poll. */
export const timeIsUp = (maybeCountdown: Option.Option<Countdown>): boolean =>
  Option.exists(maybeCountdown, (each) => each.over)

export const countdownBar = ParticipantPageDef.fragment((
  h,
  { fraction, over, secondsLeft, urgent }: Countdown
) => {
  if (over) {
    return h.div
      .class(
        "mb-4 flex items-center gap-2 rounded-[10px] bg-muted px-3 py-2.5 text-[14px] font-semibold"
      )
      .attr("role", "status")
      .children(icon(h, "lock").class("size-4"), "Time's up")
  }

  return h.div
    .class("mb-4")
    .children(
      h.div
        .class(
          "mb-2 flex items-center justify-between gap-3 text-[13px] text-muted-foreground"
        )
        .children(
          h.span.children(urgent ? "Closing soon" : "Closes in"),
          h.span
            .class(
              "font-mono text-[16px] font-medium tabular-nums",
              urgent ? "text-hidden" : "text-foreground"
            )
            .attr("role", "timer")
            .attr("aria-label", `${clockLabel(secondsLeft)} left to answer`)
            .children(clockLabel(secondsLeft))
        ),
      h.div
        .class("h-1 overflow-hidden rounded-full bg-muted")
        .children(
          h.div
            .class(
              "h-full origin-left rounded-full transition-transform duration-500 ease-linear motion-reduce:transition-none",
              urgent ? "bg-hidden" : "bg-brand"
            )
            .style({ transform: `scaleX(${fraction.toFixed(4)})` })
        )
    )
})
