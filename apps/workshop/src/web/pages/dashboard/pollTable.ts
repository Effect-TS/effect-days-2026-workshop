import { actionButton, icon, type IconName } from "#components"
import {
  clockLabel,
  countdown,
  kindLabel,
  liveCount,
  type LiveSnapshots,
  liveStatus,
  liveTimer,
  PollFilter
} from "#domain"
import type {
  Poll,
  PollId,
  PollStatus,
  Presentation,
  RunningTimer
} from "@workshop/domain"
import { Array, Option } from "effect"
import { statusPill } from "./badges.ts"
import { DashboardPageDef, DashboardPageMessage } from "./definition.ts"
import { type Segment, segmentedControl } from "./segmentedControl.ts"

const statusActions: globalThis.Record<
  PollStatus,
  { readonly iconName: IconName; readonly text: string }
> = {
  active: { iconName: "square", text: "Close" },
  closed: { iconName: "rotate", text: "Reopen" },
  draft: { iconName: "play", text: "Activate" }
}

const FILTER_TEXT: globalThis.Record<PollFilter, string> = {
  all: "All",
  draft: "Draft",
  active: "Active",
  closed: "Closed"
}

const FILTERS: ReadonlyArray<Segment> = Array.map(
  PollFilter.literals,
  (filter) => ({
    value: filter,
    text: FILTER_TEXT[filter],
    onPick: DashboardPageMessage.PickedPollFilter({ filter })
  })
)

interface PollRow {
  readonly poll: Poll
  readonly index: number
  readonly status: PollStatus
}

const statusAction = DashboardPageDef.fragment((
  h,
  { busy, poll, selected, status }: {
    readonly poll: Poll
    readonly status: PollStatus
    readonly selected: boolean
    readonly busy: boolean
  }
) => {
  const { iconName, text } = statusActions[status]

  return actionButton(h, {
    variant: "outline",
    size: "sm",
    disabled: busy,
    onPress: status === "active"
      ? DashboardPageMessage.ClickedClosePoll({ pollId: poll.id })
      : DashboardPageMessage.ClickedActivatePoll({ pollId: poll.id })
  })
    .class(
      "opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100",
      selected && "opacity-100"
    )
    .children(icon(h, iconName).class("size-3.5"), text)
})

const timeLeft = DashboardPageDef.fragment((
  h,
  { maybeNow, timer }: {
    readonly timer: RunningTimer
    readonly maybeNow: Option.Option<number>
  }
) => {
  const { secondsLeft, urgent } = countdown(
    timer,
    Option.getOrElse(maybeNow, () => timer.closesAt - timer.seconds * 1000)
  )

  return h.span
    .class(
      "inline-flex items-center gap-1 font-mono text-[11.5px] tabular-nums",
      urgent ? "text-hidden" : "text-muted-foreground"
    )
    .attr("title", "Time left on the timer")
    .children(icon(h, "timer").class("size-3"), clockLabel(secondsLeft))
})

const pollRow = DashboardPageDef.fragment((
  h,
  { index, poll, status }: PollRow,
  { busy, live, maybeNow, maybeSelectedPollId }: {
    readonly live: LiveSnapshots
    readonly maybeSelectedPollId: Option.Option<PollId>
    readonly maybeNow: Option.Option<number>
    readonly busy: boolean
  }
) => {
  const selected = Option.contains(maybeSelectedPollId, poll.id)
  const count = liveCount(poll, live)
  const timer = liveTimer(poll, live)

  return h.tr
    .key(String(poll.id))
    .class(
      "group cursor-pointer border-b border-border transition-colors last:border-b-0",
      selected
        ? "bg-muted/70 shadow-[inset_2px_0_0_var(--brand)]"
        : "hover:bg-muted/45"
    )
    .attr("aria-selected", `${selected}`)
    .on("click", () => DashboardPageMessage.ClickedPoll({ pollId: poll.id }))
    .children(
      h.td
        .class(
          "w-12 py-3 pr-3 pl-4 align-top font-mono text-xs leading-5 text-subtle-foreground"
        )
        .children(String(index + 1)),
      h.td
        .class("w-full max-w-0 py-3 pr-3")
        .children(
          h.button
            .class(
              "block max-w-full cursor-pointer text-left font-medium text-foreground focus-visible:underline focus-visible:outline-none"
            )
            .attr("type", "button")
            .on(
              "click",
              () => DashboardPageMessage.ClickedPoll({ pollId: poll.id })
            )
            .children(poll.question),
          h.div
            .class(
              "mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-subtle-foreground"
            )
            .children(
              icon(h, poll.kind === "wordCloud" ? "cloud" : "list").class(
                "size-3.5",
                poll.kind === "wordCloud" && "text-word-cloud"
              ),
              h.span
                .class("truncate")
                .attr("title", kindLabel(poll.kind))
                .children(
                  poll.kind === "wordCloud"
                    ? "Word Cloud · free text"
                    : Array.map(poll.options, (option) => option.label).join(
                      " · "
                    )
                )
            )
        ),
      h.td
        .class("py-3 pr-3")
        .children(
          h.div
            .class("flex items-center gap-2")
            .children(
              statusPill(h, status),
              timer !== null &&
                timeLeft(h, { timer, maybeNow })
            )
        ),
      h.td
        .class(
          "py-3 pr-3 text-right font-mono text-[12.5px]",
          count === 0 && "text-subtle-foreground"
        )
        .children(String(count)),
      h.td
        .class("py-3 pr-2 max-lg:hidden")
        .attr(
          "title",
          {
            shown: "Results shown",
            hidden: "Results hidden",
            revealed: "Hidden Results, revealed"
          }[poll.resultsVisibility]
        )
        .children(
          poll.resultsVisibility === "hidden"
            ? icon(h, "eyeOff").class("size-3.5 text-hidden")
            : icon(h, "eye").class("size-3.5 text-border-strong")
        ),
      h.td
        .class("w-px py-3 pr-3 text-right whitespace-nowrap")
        .children(statusAction(h, { poll, status, selected, busy }))
    )
})

const noPolls = DashboardPageDef.fragment((h) =>
  h.div
    .class(
      "flex flex-col items-center gap-3 rounded-lg border border-dashed border-border-strong px-6 py-12 text-center"
    )
    .children(
      h.p
        .class("font-medium")
        .children("No Polls yet"),
      h.p
        .class("max-w-sm text-muted-foreground")
        .children(
          "Add a Multiple Choice or Word Cloud Poll. They run in the order listed here."
        )
    )
)

const pollRows = DashboardPageDef.fragment((
  h,
  rows: ReadonlyArray<PollRow>,
  context: {
    readonly live: LiveSnapshots
    readonly maybeSelectedPollId: Option.Option<PollId>
    readonly maybeNow: Option.Option<number>
    readonly busy: boolean
  }
) =>
  h.div
    .class("overflow-hidden rounded-lg border border-border bg-card/30")
    .children(
      h.table
        .class("w-full border-collapse")
        .children(
          h.thead.children(
            h.tr
              .class(
                "border-b border-border font-mono text-[11px] text-subtle-foreground"
              )
              .children(
                h.th
                  .class("py-2.5 pr-3 pl-4 text-left font-normal")
                  .attr("scope", "col")
                  .children("#"),
                h.th
                  .class("py-2.5 pr-3 text-left font-normal")
                  .attr("scope", "col")
                  .children("Question"),
                h.th
                  .class("py-2.5 pr-3 text-left font-normal")
                  .attr("scope", "col")
                  .children("Status"),
                h.th
                  .class("py-2.5 pr-3 text-right font-normal")
                  .attr("scope", "col")
                  .children("Responses"),
                h.th
                  .class("py-2.5 pr-2 text-left font-normal max-lg:hidden")
                  .attr("scope", "col")
                  .children(
                    h.span
                      .class("sr-only")
                      .children("Hidden Results")
                  ),
                h.th
                  .class("py-2.5 pr-3")
                  .attr("scope", "col")
                  .children(
                    h.span
                      .class("sr-only")
                      .children("Actions")
                  )
              )
          ),
          h.tbody.children(
            Array.match(rows, {
              onEmpty: () => [
                h.tr
                  .key("empty")
                  .children(
                    h.td
                      .attr("colspan", "7")
                      .class("px-4 py-8 text-center text-subtle-foreground")
                      .children("No Polls with this status.")
                  )
              ],
              onNonEmpty: Array.map((row) => pollRow(h, row, context))
            })
          )
        )
    )
)

export const pollTable = DashboardPageDef.fragment((
  h,
  { busy, filter, live, maybeNow, maybeSelectedPollId, presentation }: {
    readonly presentation: Presentation
    readonly live: LiveSnapshots
    readonly filter: PollFilter
    readonly maybeSelectedPollId: Option.Option<PollId>
    readonly maybeNow: Option.Option<number>
    readonly busy: boolean
  }
) => {
  const rows = Array.filter(
    Array.map(
      presentation.polls,
      (poll, index) => ({
        poll,
        index,
        status: liveStatus(poll, live.maybePresenter)
      })
    ),
    ({ status }) => filter === "all" || status === filter
  )

  return h.section
    .class("flex flex-col gap-3")
    .children(
      h.div
        .class("flex flex-wrap items-center gap-2.5")
        .children(
          h.h2
            .class("text-[15px] font-semibold tracking-tight")
            .children("Polls"),
          h.span
            .class("font-mono text-xs text-subtle-foreground")
            .children(String(presentation.polls.length)),
          segmentedControl(h, {
            key: "filter",
            label: "Show Polls",
            segments: FILTERS,
            value: filter,
            size: "sm",
            className: "ml-2"
          }),
          h.div.class("flex-1"),
          actionButton(h, {
            variant: "outline",
            size: "sm",
            onPress: DashboardPageMessage.ClickedAddPoll({
              presentationId: presentation.id,
              kind: "multipleChoice"
            })
          })
            .children(icon(h, "list").class("size-3.5"), "Multiple Choice"),
          actionButton(h, {
            variant: "outline",
            size: "sm",
            onPress: DashboardPageMessage.ClickedAddPoll({
              presentationId: presentation.id,
              kind: "wordCloud"
            })
          })
            .children(icon(h, "cloud").class("size-3.5"), "Word Cloud")
        ),
      Array.match(presentation.polls, {
        onEmpty: () => noPolls(h),
        onNonEmpty: () =>
          pollRows(h, rows, {
            live,
            maybeSelectedPollId,
            maybeNow,
            busy
          })
      }),
      h.p
        .class("text-xs text-subtle-foreground")
        .children(
          "Only one Poll is active at a time: activating another closes the current one."
        )
    )
})
