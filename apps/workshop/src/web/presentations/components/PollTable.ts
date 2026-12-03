import { ActionButton } from "#components/ActionButton"
import { Icon, type IconName } from "#components/Icon"
import { type Segment, SegmentedControl } from "#components/SegmentedControl"
import {
  kindLabel,
  liveCount,
  type LiveSnapshots,
  liveStatus,
  type PollFilter
} from "#domain/Presentations"
import type {
  Poll,
  PollId,
  PollKind,
  PollStatus,
  Presentation
} from "@workshop/domain"
import { Array, Option } from "effect"
import type { Html } from "effect/ui/html"
import { StatusPill } from "./Parts.ts"

/** What a row's button does for a Poll of each status. */
const statusActions: Record<
  PollStatus,
  { readonly icon: IconName; readonly text: string }
> = {
  active: { icon: "square", text: "Close" },
  closed: { icon: "rotate", text: "Reopen" },
  draft: { icon: "play", text: "Activate" }
}

const FILTERS: ReadonlyArray<Segment<PollFilter>> = [
  { value: "all", text: "All" },
  { value: "draft", text: "Draft" },
  { value: "active", text: "Active" },
  { value: "closed", text: "Closed" }
]

/**
 * The Presentation's Polls in order, one row each. A row selects its Poll
 * for the inspector; its button runs the one action its status allows.
 */
export const PollTable = <M>(
  h: Html.H<M>,
  options: {
    readonly presentation: Presentation
    readonly live: LiveSnapshots
    readonly filter: PollFilter
    readonly maybeSelectedPollId: Option.Option<PollId>
    /** True while an action runs: the controls are disabled. */
    readonly busy: boolean
    readonly onSelectPoll: (pollId: PollId) => M
    readonly onFilter: (filter: PollFilter) => M
    readonly onActivatePoll: (pollId: PollId) => M
    readonly onClosePoll: (pollId: PollId) => M
    readonly onAddPoll: (kind: PollKind) => M
  }
) => {
  const { busy, filter, live, maybeSelectedPollId, presentation } = options
  const isSelected = (poll: Poll) =>
    Option.contains(maybeSelectedPollId, poll.id)
  const polls = Array.filter(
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

  const statusAction = (poll: Poll, status: PollStatus) => {
    const { icon, text } = statusActions[status]

    return ActionButton(h, {
      variant: "outline",
      size: "sm",
      disabled: busy,
      onPress: status === "active"
        ? options.onClosePoll(poll.id)
        : options.onActivatePoll(poll.id)
    })
      .class(
        "opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100",
        isSelected(poll) && "opacity-100"
      )
      .children(Icon(h, icon).class("size-3.5"), text)
  }

  const row = ({
    poll,
    index,
    status
  }: {
    readonly poll: Poll
    readonly index: number
    readonly status: PollStatus
  }) => {
    const selected = isSelected(poll)
    const count = liveCount(poll, live)

    return h.tr
      .key(String(poll.id))
      .class(
        "group cursor-pointer border-b border-border transition-colors last:border-b-0",
        selected
          ? "bg-muted/70 shadow-[inset_2px_0_0_var(--brand)]"
          : "hover:bg-muted/45"
      )
      .attr("aria-selected", `${selected}`)
      .on("click", () => options.onSelectPoll(poll.id))
      .children(
        h.td
          .class(
            "w-12 py-3 pr-3 pl-4 align-top font-mono text-xs leading-5 text-subtle-foreground"
          )
          .children(String(index + 1)),
        h.td.class("w-full max-w-0 py-3 pr-3").children(
          h.button
            .class(
              "block max-w-full cursor-pointer text-left font-medium text-foreground focus-visible:underline focus-visible:outline-none"
            )
            .attr("type", "button")
            .on("click", () => options.onSelectPoll(poll.id))
            .children(poll.question),
          h.div.class(
            "mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-subtle-foreground"
          ).children(
            Icon(h, poll.kind === "wordCloud" ? "cloud" : "list").class(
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
        h.td.class("py-3 pr-3").children(StatusPill(h, status)),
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
              ? Icon(h, "eyeOff").class("size-3.5 text-hidden")
              : Icon(h, "eye").class("size-3.5 text-border-strong")
          ),
        h.td.class("w-px py-3 pr-3 text-right whitespace-nowrap").children(
          statusAction(poll, status)
        )
      )
  }

  return h.section.class("flex flex-col gap-3").children(
    h.div.class("flex flex-wrap items-center gap-2.5").children(
      h.h2.class("text-[15px] font-semibold tracking-tight").children("Polls"),
      h.span.class("font-mono text-xs text-subtle-foreground").children(
        String(presentation.polls.length)
      ),
      SegmentedControl(h, {
        key: "filter",
        label: "Show Polls",
        segments: FILTERS,
        value: filter,
        onPick: options.onFilter,
        size: "sm",
        className: "ml-2"
      }),
      h.div.class("flex-1"),
      ActionButton(h, {
        variant: "outline",
        size: "sm",
        onPress: options.onAddPoll("multipleChoice")
      })
        .children(Icon(h, "list").class("size-3.5"), "Multiple Choice"),
      ActionButton(h, {
        variant: "outline",
        size: "sm",
        onPress: options.onAddPoll("wordCloud")
      })
        .children(Icon(h, "cloud").class("size-3.5"), "Word Cloud")
    ),
    Array.isReadonlyArrayEmpty(presentation.polls)
      ? h.div
        .class(
          "flex flex-col items-center gap-3 rounded-lg border border-dashed border-border-strong px-6 py-12 text-center"
        )
        .children(
          h.p.class("font-medium").children("No Polls yet"),
          h.p
            .class("max-w-sm text-muted-foreground")
            .children(
              "Add a Multiple Choice or Word Cloud Poll. They run in the order listed here."
            )
        )
      : h.div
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
                    h.th.class("py-2.5 pr-3 pl-4 text-left font-normal").attr(
                      "scope",
                      "col"
                    ).children("#"),
                    h.th.class("py-2.5 pr-3 text-left font-normal").attr(
                      "scope",
                      "col"
                    ).children("Question"),
                    h.th.class("py-2.5 pr-3 text-left font-normal").attr(
                      "scope",
                      "col"
                    ).children("Status"),
                    h.th.class("py-2.5 pr-3 text-right font-normal").attr(
                      "scope",
                      "col"
                    ).children("Responses"),
                    h.th
                      .class("py-2.5 pr-2 text-left font-normal max-lg:hidden")
                      .attr("scope", "col")
                      .children(
                        h.span.class("sr-only").children("Hidden Results")
                      ),
                    h.th
                      .class("py-2.5 pr-3")
                      .attr("scope", "col")
                      .children(h.span.class("sr-only").children("Actions"))
                  )
              ),
              h.tbody.children(
                Array.match(polls, {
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
                  onNonEmpty: Array.map(row)
                })
              )
            )
        ),
    h.p
      .class("text-xs text-subtle-foreground")
      .children(
        "Only one Poll is active at a time: activating another closes the current one."
      )
  )
}
