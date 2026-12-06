import { actionButton, badge, button, icon } from "#components"
import {
  clockLabel,
  Confirmation,
  countdown,
  liveCount,
  type LiveSnapshots,
  liveStatus,
  liveTimer,
  percent,
  presetLabel,
  responseCountLabel,
  swapped,
  TIMER_PRESETS
} from "#domain"
import { AppRoute } from "#routes"
import type {
  Poll,
  PollId,
  PollStatus,
  Presentation,
  PresentationId,
  ResultsSnapshot,
  RunningTimer
} from "@workshop/domain"
import { Array, Option } from "effect"
import { Switch } from "effect/ui/kit"
import { kindBadge, statusPill } from "./badges.ts"
import {
  DashboardPageDef,
  DashboardPageMessage,
  type DashboardPageModel
} from "./definition.ts"
import { segmentedControl } from "./segmentedControl.ts"

const sectionHeading = DashboardPageDef.fragment((h, text: string) =>
  h.div
    .class("mb-3 flex items-center justify-between gap-2")
    .children(
      h.h3
        .class("eyebrow font-normal")
        .children(text)
    )
)

const settingSwitch = DashboardPageDef.fragment((h, options: {
  readonly name: string
  readonly label: string
  readonly description: string
  readonly checked: boolean
  readonly disabled: boolean
  readonly onToggle: (checked: boolean) => DashboardPageMessage
}) => {
  const labelId = h.id(`${options.name}-label`)

  return h.div
    .class("flex items-start gap-3")
    .children(
      h.div
        .class("flex-1")
        .children(
          h.p
            .class("font-medium")
            .attr("id", labelId)
            .children(options.label),
          h.p
            .class("text-xs text-subtle-foreground")
            .children(options.description)
        ),
      Switch(h, {
        props: { checked: options.checked, disabled: options.disabled },
        onToggle: ({ checked }) => options.onToggle(checked),
        view: (parts) =>
          parts.root(
            h.button.class(
              "relative mt-0.5 h-[18px] w-8 shrink-0 cursor-pointer rounded-full bg-border-strong transition-colors disabled:opacity-45 data-checked:bg-brand"
            )
          )
            .attr("aria-labelledby", labelId)
            .children(
              parts.thumb(
                h.span.class(
                  "absolute top-0.5 left-0.5 size-3.5 rounded-full bg-foreground transition-transform data-checked:translate-x-3.5 data-checked:bg-background"
                )
              )
            )
      })
    )
})

const moveButton = DashboardPageDef.fragment((
  h,
  { busy, from, iconName, pollIds, presentationId, text, to }: {
    readonly presentationId: PresentationId
    readonly pollIds: ReadonlyArray<PollId>
    readonly from: number
    readonly to: number
    readonly iconName: "arrowUp" | "arrowDown"
    readonly text: string
    readonly busy: boolean
  }
) =>
  actionButton(h, {
    variant: "ghost",
    size: "iconSm",
    disabled: busy || to < 0 || to >= pollIds.length,
    onPress: DashboardPageMessage.ClickedMovePoll({
      presentationId,
      pollIds: swapped(pollIds, { from, to })
    })
  })
    .attr("title", text)
    .attr("aria-label", text)
    .children(icon(h, iconName).class("size-3.5"))
)

const statusButton = DashboardPageDef.fragment((
  h,
  { busy, poll, status }: {
    readonly poll: Poll
    readonly status: PollStatus
    readonly busy: boolean
  }
) => {
  if (status === "active") {
    return actionButton(h, {
      variant: "outline",
      disabled: busy,
      onPress: DashboardPageMessage.ClickedClosePoll({ pollId: poll.id })
    })
      .class("flex-1")
      .children(icon(h, "square").class("size-3.5"), "Close Poll")
  } else {
    return actionButton(h, {
      variant: "primary",
      disabled: busy,
      onPress: DashboardPageMessage.ClickedActivatePoll({ pollId: poll.id })
    })
      .class("flex-1")
      .children(
        icon(h, status === "closed" ? "rotate" : "play").class("size-3.5"),
        status === "closed" ? "Reopen" : "Activate"
      )
  }
})

const dangerAction = DashboardPageDef.fragment((
  h,
  { busy, confirmation, detail, text, title }: {
    readonly confirmation: Confirmation
    readonly title: string
    readonly detail: string
    readonly text: string
    readonly busy: boolean
  }
) =>
  h.div
    .class(
      "flex items-center gap-3 px-3 py-2.5 [&+&]:border-t [&+&]:border-border"
    )
    .children(
      h.div
        .class("flex-1")
        .children(
          h.p
            .class("font-medium")
            .children(title),
          h.p
            .class("text-xs text-subtle-foreground")
            .children(detail)
        ),
      actionButton(h, {
        variant: "danger",
        size: "sm",
        disabled: busy,
        onPress: DashboardPageMessage.ClickedDestructive({ confirmation })
      })
        .children(text)
    )
)

const wordCloudBody = DashboardPageDef.fragment((
  h,
  results: ResultsSnapshot
) => {
  const most = Math.max(
    1,
    ...Array.map(results.entries, (entry) => entry.count)
  )

  return Array.match(results.entries, {
    onEmpty: () =>
      h.p
        .class("text-subtle-foreground")
        .children("No entries yet."),
    onNonEmpty: (entries) =>
      h.ul
        .class("flex flex-wrap items-baseline gap-x-3 gap-y-1")
        .children(
          Array.map(entries, (entry, i) =>
            h.li
              .key(entry.text)
              .class(
                "font-semibold leading-tight",
                i === 0 ? "text-brand" : "text-foreground"
              )
              .style({
                fontSize: `${(0.85 + (entry.count / most) * 0.9).toFixed(2)}rem`
              })
              .attr("title", `${entry.text}: ${entry.count}`)
              .children(entry.text))
        )
  })
})

const multipleChoiceBody = DashboardPageDef.fragment((
  h,
  results: ResultsSnapshot
) => {
  const leader = Math.max(
    0,
    ...Array.map(results.options, (option) => option.count ?? 0)
  )

  return h.ol
    .class("flex flex-col gap-3")
    .children(
      Array.map(results.options, (option) => {
        const optionCount = option.count ?? 0
        const leads = leader > 0 && optionCount === leader

        return h.li
          .key(String(option.id))
          .children(
            h.div
              .class("mb-1.5 flex justify-between gap-2 font-medium")
              .children(
                h.span
                  .class("min-w-0 truncate")
                  .children(option.label),
                h.span
                  .class("font-mono text-xs")
                  .children(
                    String(optionCount),
                    h.span
                      .class("ml-2 text-subtle-foreground")
                      .children(`${percent(optionCount, results.total)}%`)
                  )
              ),
            h.div
              .class("h-1.5 overflow-hidden rounded-full bg-muted")
              .children(
                h.div
                  .class(
                    "h-full rounded-full transition-[width] duration-500",
                    leads ? "bg-brand" : "bg-muted-foreground"
                  )
                  .style({ width: `${percent(optionCount, results.total)}%` })
              )
          )
      })
    )
})

const resultsBody = DashboardPageDef.fragment((
  h,
  results: ResultsSnapshot
) => {
  if (results.hidden) {
    return h.div
      .class(
        "flex items-center gap-2 rounded-md border border-dashed border-border-strong px-3 py-2.5 text-muted-foreground"
      )
      .children(
        icon(h, "eyeOff").class("size-3.5 text-hidden"),
        "Results are hidden. Only the total is showing."
      )
  } else if (results.kind === "wordCloud") {
    return wordCloudBody(h, results)
  } else {
    return multipleChoiceBody(h, results)
  }
})

const inspectorHeader = DashboardPageDef.fragment((
  h,
  { busy, count, poll, presentation, status }: {
    readonly presentation: Presentation
    readonly poll: Poll
    readonly status: PollStatus
    readonly count: number
    readonly busy: boolean
  }
) => {
  const index = Option.getOrElse(
    Array.findFirstIndex(presentation.polls, (each) => each.id === poll.id),
    () => -1
  )
  const pollIds = Array.map(presentation.polls, (each) => each.id)
  const optionsLocked = poll.kind === "multipleChoice" && count > 0

  return h.div
    .class("border-b border-border bg-featured p-4 xl:sticky xl:top-0 xl:z-10")
    .children(
      h.div
        .class(
          "mb-2.5 flex items-center gap-1.5 font-mono text-[11.5px] text-subtle-foreground"
        )
        .children(
          h.span
            .class("flex-1")
            .children(`Poll ${index + 1} of ${pollIds.length}`),
          moveButton(h, {
            presentationId: presentation.id,
            pollIds,
            from: index,
            to: index - 1,
            iconName: "arrowUp",
            text: "Move up",
            busy
          }),
          moveButton(h, {
            presentationId: presentation.id,
            pollIds,
            from: index,
            to: index + 1,
            iconName: "arrowDown",
            text: "Move down",
            busy
          }),
          actionButton(h, {
            variant: "ghost",
            size: "iconSm",
            disabled: busy,
            onPress: DashboardPageMessage.ClickedEditPoll({
              poll: {
                id: poll.id,
                presentationId: poll.presentationId,
                kind: poll.kind,
                question: poll.question,
                options: Array.map(poll.options, (option) => option.label)
                  .join("\n"),
                responseCount: count
              }
            })
          })
            .attr("title", "Edit Poll")
            .attr("aria-label", "Edit Poll")
            .children(icon(h, "pencil").class("size-3.5"))
        ),
      h.h2
        .class("text-base leading-snug font-semibold tracking-tight")
        .children(poll.question),
      h.div
        .class("mt-2.5 flex flex-wrap items-center gap-1.5")
        .children(
          statusPill(h, status),
          kindBadge(h, poll.kind),
          optionsLocked &&
            h.span
              .class(badge)
              .attr("title", "Clear Responses to change the options")
              .children(icon(h, "lock").class("size-3.5"), "Options locked")
        ),
      h.div
        .class("mt-3.5 flex gap-2")
        .children(
          statusButton(h, { poll, status, busy }),
          h.a
            .class(button("outline"), "flex-1")
            .attr(
              "href",
              AppRoute.Results.href({ params: { pollId: poll.id } })
            )
            .children(icon(h, "chart").class("size-3.5"), "Results page")
        )
    )
})

const liveResults = DashboardPageDef.fragment((
  h,
  { count, maybeResults, status }: {
    readonly maybeResults: Option.Option<ResultsSnapshot>
    readonly status: PollStatus
    readonly count: number
  }
) =>
  h.section
    .class("border-b border-border p-4")
    .children(
      sectionHeading(h, "live results"),
      h.div
        .class("mb-3.5 flex items-baseline gap-2")
        .children(
          h.span
            .class("font-mono text-[28px] font-medium tracking-tighter")
            .children(String(count)),
          h.span
            .class("text-subtle-foreground")
            .children(count === 1 ? "response" : "responses"),
          status === "active" &&
            h.span
              .class(
                "ml-auto inline-flex items-center gap-1.5 font-mono text-xs text-brand"
              )
              .children(h.span.class("live-dot"), "live")
        ),
      Option.match(maybeResults, {
        onNone: () =>
          h.p
            .class("text-subtle-foreground")
            .children("Loading results…"),
        onSome: (results) => resultsBody(h, results)
      })
    )
)

const runningTimer = DashboardPageDef.fragment((
  h,
  { maybeNow, timer }: {
    readonly timer: RunningTimer
    readonly maybeNow: Option.Option<number>
  }
) => {
  // Before the first tick, show the full time limit.
  const now = Option.getOrElse(
    maybeNow,
    () => timer.closesAt - timer.seconds * 1000
  )
  const { fraction, over, secondsLeft, urgent } = countdown(timer, now)

  return [
    h.div
      .class("flex items-baseline justify-between gap-3")
      .children(
        h.span
          .class(
            "font-mono text-[34px] leading-none font-medium tracking-tighter tabular-nums",
            urgent && "text-hidden"
          )
          .attr("role", "timer")
          .attr("aria-label", `${clockLabel(secondsLeft)} left`)
          .children(clockLabel(secondsLeft)),
        h.span
          .class("text-xs text-subtle-foreground")
          .children(`of ${clockLabel(timer.seconds)}`)
      ),
    h.div
      .class("mt-3 h-1 overflow-hidden rounded-full bg-muted")
      .children(
        h.div
          .class(
            "h-full origin-left rounded-full transition-transform duration-500 ease-linear motion-reduce:transition-none",
            urgent ? "bg-hidden" : "bg-brand"
          )
          .style({ transform: `scaleX(${fraction.toFixed(4)})` })
      ),
    h.p
      .class("mt-2.5 text-xs text-subtle-foreground")
      .children(
        over
          ? "Time's up. Closing the Poll…"
          : "Closes the Poll when time runs out. Closing it yourself stops the timer."
      )
  ]
})

const timerSetup = DashboardPageDef.fragment((
  h,
  { busy, poll, status, timerSeconds }: {
    readonly poll: Poll
    readonly status: PollStatus
    readonly timerSeconds: number
    readonly busy: boolean
  }
) => [
  segmentedControl(h, {
    key: "timer-preset",
    label: "Time limit",
    size: "md",
    value: String(timerSeconds),
    segments: Array.map(TIMER_PRESETS, (seconds) => ({
      value: String(seconds),
      text: presetLabel(seconds),
      onPick: DashboardPageMessage.PickedTimerPreset({ seconds })
    }))
  }),
  actionButton(h, {
    variant: "outline",
    disabled: busy,
    onPress: DashboardPageMessage.ClickedStartTimer({
      pollId: poll.id,
      seconds: timerSeconds
    })
  })
    .class("mt-3 w-full")
    .children(
      icon(h, "timer").class("size-3.5"),
      `Start ${clockLabel(timerSeconds)} timer`
    ),
  h.p
    .class("mt-2.5 text-xs text-subtle-foreground")
    .children(
      status === "active"
        ? "Keeps the Poll active and closes it when time runs out."
        : "Activates the Poll and closes it when time runs out."
    )
])

const timerSection = DashboardPageDef.fragment((
  h,
  { busy, maybeNow, poll, status, timer, timerSeconds }: {
    readonly poll: Poll
    readonly status: PollStatus
    readonly timer: RunningTimer | null
    readonly timerSeconds: number
    readonly maybeNow: Option.Option<number>
    readonly busy: boolean
  }
) =>
  h.section
    .class("border-b border-border p-4")
    .attr("aria-label", "Timer")
    .children(
      sectionHeading(h, "timer"),
      timer === null
        ? timerSetup(h, { poll, status, timerSeconds, busy })
        : runningTimer(h, { timer, maybeNow })
    )
)

const audienceVisibility = DashboardPageDef.fragment((
  h,
  { busy, poll }: { readonly poll: Poll; readonly busy: boolean }
) =>
  h.section
    .class("border-b border-border p-4")
    .children(
      sectionHeading(h, "audience visibility"),
      settingSwitch(h, {
        name: "hidden-results",
        label: "Hide results",
        description:
          "The audience and your slides see only the total until you reveal them.",
        checked: poll.resultsVisibility !== "shown",
        disabled: busy,
        onToggle: (hiddenResults) =>
          DashboardPageMessage.ToggledHiddenResultsSwitch({
            pollId: poll.id,
            hiddenResults
          })
      }),
      h.div
        .class("mt-3.5 flex items-start gap-3")
        .children(
          h.div
            .class("flex-1")
            .children(
              h.p
                .class("font-medium")
                .children("Reveal results"),
              h.p
                .class("text-xs text-subtle-foreground")
                .children(
                  {
                    shown: "Results are showing to everyone.",
                    hidden: "Show the results to everyone now.",
                    revealed:
                      "Revealed. Turning Hide results off and on hides them again."
                  }[poll.resultsVisibility]
                )
            ),
          actionButton(h, {
            variant: "outline",
            size: "sm",
            disabled: busy || poll.resultsVisibility !== "hidden",
            onPress: DashboardPageMessage.ClickedRevealResults({
              pollId: poll.id
            })
          }).children(icon(h, "eye").class("size-3.5"), "Reveal")
        )
    )
)

const dangerZone = DashboardPageDef.fragment((
  h,
  { busy, count, poll }: {
    readonly poll: Poll
    readonly count: number
    readonly busy: boolean
  }
) =>
  h.section
    .class("m-4 overflow-hidden rounded-lg border border-destructive/35")
    .children(
      h.h3
        .class(
          "eyebrow border-b border-destructive/35 px-3 py-2 font-normal text-destructive"
        )
        .children("danger zone"),
      count > 0 &&
        dangerAction(h, {
          confirmation: Confirmation.ClearResponses({
            pollId: poll.id,
            question: poll.question,
            responseCount: count
          }),
          title: "Clear Responses",
          detail: `Removes ${
            responseCountLabel(count).toLowerCase()
          }. This can't be undone.`,
          text: "Clear…",
          busy
        }),
      dangerAction(h, {
        confirmation: Confirmation.DeletePoll({
          pollId: poll.id,
          question: poll.question,
          responseCount: count
        }),
        title: "Delete Poll",
        detail: "Removes the Poll and its Responses.",
        text: "Delete…",
        busy
      })
    )
)

export const pollInspector = DashboardPageDef.fragment((
  h,
  { busy, live, model, poll, presentation }: {
    readonly presentation: Presentation
    readonly poll: Poll
    readonly live: LiveSnapshots
    readonly model: DashboardPageModel
    readonly busy: boolean
  }
) => {
  const status = liveStatus(poll, live.maybePresenter)
  const timer = liveTimer(poll, live)
  const count = liveCount(poll, live)
  const maybeResults = Option.filter(
    live.maybeInspected,
    (results) => results.pollId === poll.id
  )

  return h.aside
    .class(
      "flex min-h-0 flex-col border-border bg-featured xl:overflow-auto xl:border-l max-xl:border-t"
    )
    .attr("aria-label", "Selected Poll")
    .children(
      inspectorHeader(h, { presentation, poll, status, count, busy }),
      timerSection(h, {
        poll,
        status,
        timer,
        timerSeconds: model.timerSeconds,
        maybeNow: model.maybeNow,
        busy
      }),
      liveResults(h, { maybeResults, status, count }),
      audienceVisibility(h, { poll, busy }),
      dangerZone(h, { poll, count, busy })
    )
})
