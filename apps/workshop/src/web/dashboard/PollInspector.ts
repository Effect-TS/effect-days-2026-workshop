import {
  type Poll,
  type PollId,
  type PollStatus,
  type Presentation,
  resultsPath,
  type ResultsSnapshot
} from "@workshop/domain"
import { Array, Match, Option } from "effect"
import { icon, type IconName } from "../ui/Icon.ts"
import { badge, button } from "../ui/Styles.ts"
import { DashboardPageDef, Message, type Model, PendingConfirmation } from "./definition.ts"
import { liveCount, liveStatus, percent, responseCountLabel, swap } from "./derived.ts"
import { kindBadge, sectionHeading, statusPill } from "./Parts.ts"

/**
 * The selected Poll in full: live results, Hidden Results, its place in the
 * order and the destructive actions.
 */
export const pollInspector = DashboardPageDef.fragment(
  (
    h,
    { presentation, poll, model }: { readonly presentation: Presentation; readonly poll: Poll; readonly model: Model }
  ) => {
    const status = liveStatus(poll, model)
    const count = liveCount(poll, model)

    return h.aside
      .class("flex min-h-0 flex-col border-border bg-featured xl:overflow-auto xl:border-l max-xl:border-t")
      .attr("aria-label", "Selected Poll")
      .children(
        inspectorHeader(h, { presentation, poll, model, status, count }),
        liveResults(h, { poll, model, status, count }),
        audienceVisibility(h, { poll, busy: model.busy }),
        dangerZone(h, { poll, busy: model.busy, count })
      )
  }
)

// -----------------------------------------------------------------------------
// Header and controls
// -----------------------------------------------------------------------------

/** The Poll's place in the order, its question, status and kind, and the buttons that run it. */
const inspectorHeader = DashboardPageDef.fragment(
  (
    h,
    {
      presentation,
      poll,
      model,
      status,
      count
    }: {
      readonly presentation: Presentation
      readonly poll: Poll
      readonly model: Model
      readonly status: PollStatus
      readonly count: number
    }
  ) => {
    const pollIds = Array.map(presentation.polls, (each) => each.id)
    const maybeIndex = Array.findFirstIndex(presentation.polls, (each) => each.id === poll.id)
    const reorderedBy = (offset: number) =>
      Option.flatMap(maybeIndex, (index) => swap(pollIds, { from: index, to: index + offset }))
    const optionsLocked = poll.kind === "multipleChoice" && count > 0

    return h.div.class("border-b border-border bg-featured p-4 xl:sticky xl:top-0 xl:z-10").children(
      h.div.class("mb-2.5 flex items-center gap-1.5 font-mono text-[11.5px] text-subtle-foreground").children(
        h.span.class("flex-1").children(
          Option.match(maybeIndex, {
            onNone: () => `${pollIds.length} Polls`,
            onSome: (index) => `Poll ${index + 1} of ${pollIds.length}`
          })
        ),
        moveButton(h, {
          presentation,
          maybeReordered: reorderedBy(-1),
          iconName: "arrowUp",
          text: "Move up",
          busy: model.busy
        }),
        moveButton(h, {
          presentation,
          maybeReordered: reorderedBy(1),
          iconName: "arrowDown",
          text: "Move down",
          busy: model.busy
        }),
        h.button
          .class(button("ghost", "iconSm"))
          .attr("type", "button")
          .attr("title", "Edit Poll")
          .attr("aria-label", "Edit Poll")
          .disabled(model.busy)
          .on("click", () =>
            Message.ClickedEditPoll({
              poll: {
                id: poll.id,
                presentationId: poll.presentationId,
                kind: poll.kind,
                question: poll.question,
                options: Array.map(poll.options, (option) => option.label).join("\n"),
                responseCount: count
              }
            })
          )
          .children(icon(h, "pencil").class("size-3.5"))
      ),
      h.h2.class("text-base leading-snug font-semibold tracking-tight").children(poll.question),
      h.div
        .class("mt-2.5 flex flex-wrap items-center gap-1.5")
        .children(
          statusPill(h, status),
          kindBadge(h, poll.kind),
          optionsLocked
            ? h.span
                .class(badge)
                .attr("title", "Clear Responses to change the options")
                .children(icon(h, "lock").class("size-3.5"), "Options locked")
            : null
        ),
      h.div
        .class("mt-3.5 flex gap-2")
        .children(
          statusButton(h, { poll, status, busy: model.busy }),
          h.a
            .class(button("outline"), "flex-1")
            .attr("href", resultsPath(poll.id))
            .children(icon(h, "chart").class("size-3.5"), "Results page")
        )
    )
  }
)

const moveButton = DashboardPageDef.fragment(
  (
    h,
    {
      presentation,
      maybeReordered,
      iconName,
      text,
      busy
    }: {
      readonly presentation: Presentation
      /** The Poll order after the move, or none when the Poll can't move that way. */
      readonly maybeReordered: Option.Option<ReadonlyArray<PollId>>
      readonly iconName: "arrowUp" | "arrowDown"
      readonly text: string
      readonly busy: boolean
    }
  ) =>
    h.button
      .class(button("ghost", "iconSm"))
      .attr("type", "button")
      .attr("title", text)
      .attr("aria-label", text)
      .disabled(busy || Option.isNone(maybeReordered))
      .on("click", () =>
        Option.getOrUndefined(
          Option.map(maybeReordered, (pollIds) => Message.ClickedMovePoll({ presentationId: presentation.id, pollIds }))
        )
      )
      .children(icon(h, iconName).class("size-3.5"))
)

/** Close while Active, else Activate a Draft or Reopen a Closed Poll. */
const statusButton = DashboardPageDef.fragment(
  (h, { poll, status, busy }: { readonly poll: Poll; readonly status: PollStatus; readonly busy: boolean }) =>
    Match.value(status).pipe(
      Match.when("active", () =>
        h.button
          .class(button("outline"), "flex-1")
          .attr("type", "button")
          .disabled(busy)
          .on("click", () => Message.ClickedClosePoll({ pollId: poll.id }))
          .children(icon(h, "square").class("size-3.5"), "Close Poll")
      ),
      Match.when("closed", () => activateButton(h, { poll, busy, iconName: "rotate", text: "Reopen" })),
      Match.when("draft", () => activateButton(h, { poll, busy, iconName: "play", text: "Activate" })),
      Match.exhaustive
    )
)

const activateButton = DashboardPageDef.fragment(
  (
    h,
    {
      poll,
      busy,
      iconName,
      text
    }: { readonly poll: Poll; readonly busy: boolean; readonly iconName: IconName; readonly text: string }
  ) =>
    h.button
      .class(button("primary"), "flex-1")
      .attr("type", "button")
      .disabled(busy)
      .on("click", () => Message.ClickedActivatePoll({ pollId: poll.id }))
      .children(icon(h, iconName).class("size-3.5"), text)
)

// -----------------------------------------------------------------------------
// Live results
// -----------------------------------------------------------------------------

const liveResults = DashboardPageDef.fragment(
  (
    h,
    {
      poll,
      model,
      status,
      count
    }: { readonly poll: Poll; readonly model: Model; readonly status: PollStatus; readonly count: number }
  ) =>
    h.section.class("border-b border-border p-4").children(
      sectionHeading(h, "live results"),
      h.div
        .class("mb-3.5 flex items-baseline gap-2")
        .children(
          h.span.class("font-mono text-[28px] font-medium tracking-tighter").children(String(count)),
          h.span.class("text-subtle-foreground").children(count === 1 ? "response" : "responses"),
          status === "active"
            ? h.span
                .class("ml-auto inline-flex items-center gap-1.5 font-mono text-xs text-brand")
                .children(h.span.class("live-dot"), "live")
            : null
        ),
      Option.match(
        Option.filter(model.maybeInspected, (inspected) => inspected.pollId === poll.id),
        {
          onNone: () => h.p.class("text-subtle-foreground").children("Loading results…"),
          onSome: (results) => resultsBody(h, results)
        }
      )
    )
)

/** Bars for Multiple Choice, sized words for a Word Cloud, or a note while results are hidden. */
const resultsBody = DashboardPageDef.fragment((h, results: ResultsSnapshot) => {
  if (results.hidden) {
    return h.div
      .class(
        "flex items-center gap-2 rounded-md border border-dashed border-border-strong px-3 py-2.5 text-muted-foreground"
      )
      .children(icon(h, "eyeOff").class("size-3.5 text-hidden"), "Results are hidden. Only the total is showing.")
  } else {
    return results.kind === "wordCloud" ? wordCloudResults(h, results) : choiceResults(h, results)
  }
})

const wordCloudResults = DashboardPageDef.fragment((h, results: ResultsSnapshot) => {
  const most = Math.max(1, ...Array.map(results.entries, (entry) => entry.count))

  return Array.match(results.entries, {
    onEmpty: () => h.p.class("text-subtle-foreground").children("No entries yet."),
    onNonEmpty: (entries) =>
      h.ul.class("flex flex-wrap items-baseline gap-x-3 gap-y-1").children(
        ...Array.map(entries, (entry, i) =>
          h.li
            .key(entry.text)
            .class("font-semibold leading-tight", i === 0 ? "text-brand" : "text-foreground")
            .style({ fontSize: `${(0.85 + (entry.count / most) * 0.9).toFixed(2)}rem` })
            .attr("title", `${entry.text}: ${entry.count}`)
            .children(entry.text)
        )
      )
  })
})

const choiceResults = DashboardPageDef.fragment((h, results: ResultsSnapshot) => {
  const leader = Math.max(0, ...Array.map(results.options, (option) => option.count ?? 0))

  return h.ol.class("flex flex-col gap-3").children(
    ...Array.map(results.options, (option) => {
      const optionCount = option.count ?? 0
      const leads = leader > 0 && optionCount === leader

      return h.li
        .key(String(option.id))
        .children(
          h.div
            .class("mb-1.5 flex justify-between gap-2 font-medium")
            .children(
              h.span.class("min-w-0 truncate").children(option.label),
              h.span
                .class("font-mono text-xs")
                .children(
                  String(optionCount),
                  h.span.class("ml-2 text-subtle-foreground").children(`${percent(optionCount, results.total)}%`)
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

// -----------------------------------------------------------------------------
// Audience visibility
// -----------------------------------------------------------------------------

/** The Hide results switch, and the button that reveals hidden results. */
const audienceVisibility = DashboardPageDef.fragment(
  (h, { poll, busy }: { readonly poll: Poll; readonly busy: boolean }) => {
    const hidesResults = poll.resultsVisibility !== "shown"

    return h.section.class("border-b border-border p-4").children(
      sectionHeading(h, "audience visibility"),
      h.div.class("flex items-start gap-3").children(
        h.div
          .class("flex-1")
          .children(
            h.p.class("font-medium").attr("id", "hidden-results-label").children("Hide results"),
            h.p
              .class("text-xs text-subtle-foreground")
              .children("The audience and your slides see only the total until you reveal them.")
          ),
        h.button
          .class(
            "relative mt-0.5 h-[18px] w-8 shrink-0 cursor-pointer rounded-full transition-colors disabled:opacity-45",
            hidesResults ? "bg-brand" : "bg-border-strong"
          )
          .attr("type", "button")
          .attr("role", "switch")
          .attr("aria-checked", `${hidesResults}`)
          .attr("aria-labelledby", "hidden-results-label")
          .disabled(busy)
          .on("click", () => Message.ClickedHiddenResults({ pollId: poll.id, hiddenResults: !hidesResults }))
          .children(
            h.span.class(
              "absolute top-0.5 left-0.5 size-3.5 rounded-full transition-transform",
              hidesResults ? "translate-x-3.5 bg-background" : "bg-foreground"
            )
          )
      ),
      h.div.class("mt-3.5 flex items-start gap-3").children(
        h.div.class("flex-1").children(
          h.p.class("font-medium").children("Reveal results"),
          h.p.class("text-xs text-subtle-foreground").children(
            {
              shown: "Results are showing to everyone.",
              hidden: "Show the results to everyone now.",
              revealed: "Revealed. Turning Hide results off and on hides them again."
            }[poll.resultsVisibility]
          )
        ),
        h.button
          .class(button("outline", "sm"))
          .attr("type", "button")
          .disabled(busy || poll.resultsVisibility !== "hidden")
          .on("click", () => Message.ClickedRevealResults({ pollId: poll.id }))
          .children(icon(h, "eye").class("size-3.5"), "Reveal")
      )
    )
  }
)

// -----------------------------------------------------------------------------
// Danger zone
// -----------------------------------------------------------------------------

/** Clear Responses, once there are any, and Delete Poll, each confirmed in a dialog. */
const dangerZone = DashboardPageDef.fragment(
  (h, { poll, busy, count }: { readonly poll: Poll; readonly busy: boolean; readonly count: number }) =>
    h.section.class("m-4 overflow-hidden rounded-lg border border-destructive/35").children(
      h.h3
        .class("eyebrow border-b border-destructive/35 px-3 py-2 font-normal text-destructive")
        .children("danger zone"),
      count > 0
        ? destructiveAction(h, {
            pending: PendingConfirmation.ClearResponses({
              pollId: poll.id,
              question: poll.question,
              responseCount: count
            }),
            title: "Clear Responses",
            detail: `Removes ${responseCountLabel(count).toLowerCase()}. This can't be undone.`,
            text: "Clear…",
            busy
          })
        : null,
      destructiveAction(h, {
        pending: PendingConfirmation.DeletePoll({ pollId: poll.id, question: poll.question, responseCount: count }),
        title: "Delete Poll",
        detail: "Removes the Poll and its Responses.",
        text: "Delete…",
        busy
      })
    )
)

const destructiveAction = DashboardPageDef.fragment(
  (
    h,
    {
      pending,
      title,
      detail,
      text,
      busy
    }: {
      readonly pending: PendingConfirmation
      readonly title: string
      readonly detail: string
      readonly text: string
      readonly busy: boolean
    }
  ) =>
    h.div.class("flex items-center gap-3 px-3 py-2.5 [&+&]:border-t [&+&]:border-border").children(
      h.div
        .class("flex-1")
        .children(
          h.p.class("font-medium").children(title),
          h.p.class("text-xs text-subtle-foreground").children(detail)
        ),
      h.button
        .class(button("danger", "sm"))
        .attr("type", "button")
        .disabled(busy)
        .on("click", () => Message.ClickedDestructive({ pending }))
        .children(text)
    )
)
