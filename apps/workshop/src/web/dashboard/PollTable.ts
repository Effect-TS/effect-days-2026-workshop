import type { Poll, PollStatus, Presentation } from "@workshop/domain"
import { Array, Match, Option, pipe } from "effect"
import { icon, type IconName } from "../ui/Icon.ts"
import { button } from "../ui/Styles.ts"
import { DashboardPageDef, Message, type Model, type PollFilter } from "./definition.ts"
import { kindLabel, liveCount, liveStatus } from "./derived.ts"
import { statusPill } from "./Parts.ts"

const FILTERS: ReadonlyArray<readonly [PollFilter, string]> = [
  ["all", "All"],
  ["draft", "Draft"],
  ["active", "Active"],
  ["closed", "Closed"]
]

/** One Poll in the table, with its place in the order and its live status. */
interface PollRow {
  readonly poll: Poll
  readonly index: number
  readonly status: PollStatus
}

/**
 * The Presentation's Polls in order, one row each. A row selects its Poll
 * for the inspector; its button runs the one action its status allows.
 */
export const pollTable = DashboardPageDef.fragment(
  (
    h,
    {
      presentation,
      model,
      maybeSelected
    }: { readonly presentation: Presentation; readonly model: Model; readonly maybeSelected: Option.Option<Poll> }
  ) =>
    h.section.class("flex flex-col gap-3").children(
      pollToolbar(h, { presentation, model }),
      Array.match(presentation.polls, {
        onEmpty: () => noPolls(h),
        onNonEmpty: () => pollRows(h, { presentation, model, maybeSelected })
      }),
      h.p
        .class("text-xs text-subtle-foreground")
        .children("Only one Poll is active at a time: activating another closes the current one.")
    )
)

/** The heading and count, the status filter, and the buttons that add a Poll. */
const pollToolbar = DashboardPageDef.fragment(
  (h, { presentation, model }: { readonly presentation: Presentation; readonly model: Model }) =>
    h.div.class("flex flex-wrap items-center gap-2.5").children(
      h.h2.class("text-[15px] font-semibold tracking-tight").children("Polls"),
      h.span.class("font-mono text-xs text-subtle-foreground").children(String(presentation.polls.length)),
      h.div
        .class("ml-2 inline-flex rounded-md border border-border p-0.5")
        .attr("role", "group")
        .attr("aria-label", "Show Polls")
        .children(
          ...Array.map(FILTERS, ([filter, text]) =>
            h.button
              .class(
                "cursor-pointer rounded-sm px-2.5 py-0.5 text-xs font-medium transition-colors",
                model.filter === filter ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
              )
              .attr("type", "button")
              .attr("aria-pressed", `${model.filter === filter}`)
              .on("click", () => Message.ClickedFilter({ filter }))
              .children(text)
          )
        ),
      h.div.class("flex-1"),
      h.button
        .class(button("outline", "sm"))
        .attr("type", "button")
        .on("click", () => Message.ClickedAddPoll({ presentationId: presentation.id, kind: "multipleChoice" }))
        .children(icon(h, "list").class("size-3.5"), "Multiple Choice"),
      h.button
        .class(button("outline", "sm"))
        .attr("type", "button")
        .on("click", () => Message.ClickedAddPoll({ presentationId: presentation.id, kind: "wordCloud" }))
        .children(icon(h, "cloud").class("size-3.5"), "Word Cloud")
    )
)

const noPolls = DashboardPageDef.fragment((h) =>
  h.div
    .class(
      "flex flex-col items-center gap-3 rounded-lg border border-dashed border-border-strong px-6 py-12 text-center"
    )
    .children(
      h.p.class("font-medium").children("No Polls yet"),
      h.p
        .class("max-w-sm text-muted-foreground")
        .children("Add a Multiple Choice or Word Cloud Poll. They run in the order listed here.")
    )
)

/** The table of the Polls the filter lets through. */
const pollRows = DashboardPageDef.fragment(
  (
    h,
    {
      presentation,
      model,
      maybeSelected
    }: { readonly presentation: Presentation; readonly model: Model; readonly maybeSelected: Option.Option<Poll> }
  ) => {
    const rows = pipe(
      presentation.polls,
      Array.map((poll, index): PollRow => ({ poll, index, status: liveStatus(poll, model) })),
      Array.filter(({ status }) => model.filter === "all" || status === model.filter)
    )

    return h.div.class("overflow-hidden rounded-lg border border-border bg-card/30").children(
      h.table.class("w-full border-collapse").children(
        tableHead(h),
        h.tbody.children(
          ...Array.match(rows, {
            onEmpty: () => [noMatchingPolls(h)],
            onNonEmpty: (matching) =>
              Array.map(matching, (row) =>
                pollRow(h, {
                  row,
                  model,
                  isSelected: Option.exists(maybeSelected, (selected) => selected.id === row.poll.id)
                })
              )
          })
        )
      )
    )
  }
)

const tableHead = DashboardPageDef.fragment((h) =>
  h.thead.children(
    h.tr
      .class("border-b border-border font-mono text-[11px] text-subtle-foreground")
      .children(
        h.th.class("py-2.5 pr-3 pl-4 text-left font-normal").attr("scope", "col").children("#"),
        h.th.class("py-2.5 pr-3 text-left font-normal").attr("scope", "col").children("Question"),
        h.th.class("py-2.5 pr-3 text-left font-normal").attr("scope", "col").children("Status"),
        h.th.class("py-2.5 pr-3 text-right font-normal").attr("scope", "col").children("Responses"),
        h.th
          .class("py-2.5 pr-2 text-left font-normal max-lg:hidden")
          .attr("scope", "col")
          .children(h.span.class("sr-only").children("Hidden Results")),
        h.th.class("py-2.5 pr-3").attr("scope", "col").children(h.span.class("sr-only").children("Actions"))
      )
  )
)

const noMatchingPolls = DashboardPageDef.fragment((h) =>
  h.tr
    .key("empty")
    .children(
      h.td
        .attr("colspan", "7")
        .class("px-4 py-8 text-center text-subtle-foreground")
        .children("No Polls with this status.")
    )
)

const pollRow = DashboardPageDef.fragment(
  (
    h,
    {
      row: { poll, index, status },
      model,
      isSelected
    }: { readonly row: PollRow; readonly model: Model; readonly isSelected: boolean }
  ) => {
    const count = liveCount(poll, model)

    return h.tr
      .key(String(poll.id))
      .class(
        "group cursor-pointer border-b border-border transition-colors last:border-b-0",
        isSelected ? "bg-muted/70 shadow-[inset_2px_0_0_var(--brand)]" : "hover:bg-muted/45"
      )
      .attr("aria-selected", `${isSelected}`)
      .on("click", () => Message.ClickedSelectPoll({ pollId: poll.id }))
      .children(
        h.td
          .class("w-12 py-3 pr-3 pl-4 align-top font-mono text-xs leading-5 text-subtle-foreground")
          .children(String(index + 1)),
        h.td.class("w-full max-w-0 py-3 pr-3").children(
          h.button
            .class(
              "block max-w-full cursor-pointer text-left font-medium text-foreground focus-visible:underline focus-visible:outline-none"
            )
            .attr("type", "button")
            .on("click", () => Message.ClickedSelectPoll({ pollId: poll.id }))
            .children(poll.question),
          h.div.class("mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-subtle-foreground").children(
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
                  : Array.map(poll.options, (option) => option.label).join(" · ")
              )
          )
        ),
        h.td.class("py-3 pr-3").children(statusPill(h, status)),
        h.td
          .class("py-3 pr-3 text-right font-mono text-[12.5px]", count === 0 && "text-subtle-foreground")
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
          .children(statusAction(h, { poll, status, busy: model.busy, isSelected }))
      )
  }
)

/** The one action a Poll's status allows: Close while Active, else Activate or Reopen. */
const statusAction = DashboardPageDef.fragment(
  (
    h,
    {
      poll,
      status,
      busy,
      isSelected
    }: { readonly poll: Poll; readonly status: PollStatus; readonly busy: boolean; readonly isSelected: boolean }
  ) =>
    Match.value(status).pipe(
      Match.when("active", () =>
        statusActionButton(h, {
          message: Message.ClickedClosePoll({ pollId: poll.id }),
          iconName: "square",
          text: "Close",
          busy,
          isSelected
        })
      ),
      Match.when("closed", () =>
        statusActionButton(h, {
          message: Message.ClickedActivatePoll({ pollId: poll.id }),
          iconName: "rotate",
          text: "Reopen",
          busy,
          isSelected
        })
      ),
      Match.when("draft", () =>
        statusActionButton(h, {
          message: Message.ClickedActivatePoll({ pollId: poll.id }),
          iconName: "play",
          text: "Activate",
          busy,
          isSelected
        })
      ),
      Match.exhaustive
    )
)

const statusActionButton = DashboardPageDef.fragment(
  (
    h,
    {
      message,
      iconName,
      text,
      busy,
      isSelected
    }: {
      readonly message: Message
      readonly iconName: IconName
      readonly text: string
      readonly busy: boolean
      readonly isSelected: boolean
    }
  ) =>
    h.button
      .class(
        button("outline", "sm"),
        "opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100",
        isSelected && "opacity-100"
      )
      .attr("type", "button")
      .disabled(busy)
      .on("click", () => message)
      .children(icon(h, iconName).class("size-3.5"), text)
)
