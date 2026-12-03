import { ActionButton } from "#components/ActionButton"
import { Icon } from "#components/Icon"
import { SettingSwitch } from "#components/SettingSwitch"
import { badge, button } from "#components/Styles"
import {
  Confirmation,
  liveCount,
  type LiveSnapshots,
  liveStatus,
  percent,
  responseCountLabel,
  swapped
} from "#domain/Presentations"
import type {
  Poll,
  PollId,
  Presentation,
  ResultsSnapshot
} from "@workshop/domain"
import { Array, Option } from "effect"
import type { Html } from "effect/ui/html"
import { AppRoute } from "../../routes.ts"
import { KindBadge, SectionHeading, StatusPill } from "./Parts.ts"

/**
 * The selected Poll in full: live results, Hidden Results, its place in the
 * order and the destructive actions.
 */
export const PollInspector = <M>(
  h: Html.H<M>,
  options: {
    readonly presentation: Presentation
    readonly poll: Poll
    readonly live: LiveSnapshots
    /** True while an action runs: the controls are disabled. */
    readonly busy: boolean
    readonly onMovePolls: (pollIds: ReadonlyArray<PollId>) => M
    readonly onEditPoll: (responseCount: number) => M
    readonly onActivatePoll: M
    readonly onClosePoll: M
    readonly onHiddenResults: (hiddenResults: boolean) => M
    readonly onRevealResults: M
    readonly onConfirm: (confirmation: Confirmation) => M
  }
) => {
  const { busy, live, poll, presentation } = options
  const status = liveStatus(poll, live.maybePresenter)
  const count = liveCount(poll, live)
  const index = Option.getOrElse(
    Array.findFirstIndex(presentation.polls, (each) => each.id === poll.id),
    () => -1
  )
  const pollIds = Array.map(presentation.polls, (each) => each.id)
  const maybeResults = Option.filter(
    live.maybeInspected,
    (results) => results.pollId === poll.id
  )
  const optionsLocked = poll.kind === "multipleChoice" && count > 0

  const move = ({ icon, text, to }: {
    readonly to: number
    readonly icon: "arrowUp" | "arrowDown"
    readonly text: string
  }) =>
    ActionButton(h, {
      variant: "ghost",
      size: "iconSm",
      disabled: busy || to < 0 || to >= pollIds.length,
      onPress: options.onMovePolls(swapped(pollIds, { from: index, to }))
    })
      .attr("title", text)
      .attr("aria-label", text)
      .children(Icon(h, icon).class("size-3.5"))

  const statusButton = status === "active"
    ? ActionButton(h, {
      variant: "outline",
      disabled: busy,
      onPress: options.onClosePoll
    })
      .class("flex-1")
      .children(Icon(h, "square").class("size-3.5"), "Close Poll")
    : ActionButton(h, {
      variant: "primary",
      disabled: busy,
      onPress: options.onActivatePoll
    })
      .class("flex-1")
      .children(
        Icon(h, status === "closed" ? "rotate" : "play").class("size-3.5"),
        status === "closed" ? "Reopen" : "Activate"
      )

  const destructive = ({ confirmation, detail, text, title }: {
    readonly confirmation: Confirmation
    readonly title: string
    readonly detail: string
    readonly text: string
  }) =>
    h.div.class(
      "flex items-center gap-3 px-3 py-2.5 [&+&]:border-t [&+&]:border-border"
    ).children(
      h.div
        .class("flex-1")
        .children(
          h.p.class("font-medium").children(title),
          h.p.class("text-xs text-subtle-foreground").children(detail)
        ),
      ActionButton(h, {
        variant: "danger",
        size: "sm",
        disabled: busy,
        onPress: options.onConfirm(confirmation)
      })
        .children(text)
    )

  return h.aside
    .class(
      "flex min-h-0 flex-col border-border bg-featured xl:overflow-auto xl:border-l max-xl:border-t"
    )
    .attr("aria-label", "Selected Poll")
    .children(
      h.div.class(
        "border-b border-border bg-featured p-4 xl:sticky xl:top-0 xl:z-10"
      ).children(
        h.div.class(
          "mb-2.5 flex items-center gap-1.5 font-mono text-[11.5px] text-subtle-foreground"
        ).children(
          h.span.class("flex-1").children(
            `Poll ${index + 1} of ${pollIds.length}`
          ),
          move({ to: index - 1, icon: "arrowUp", text: "Move up" }),
          move({ to: index + 1, icon: "arrowDown", text: "Move down" }),
          ActionButton(h, {
            variant: "ghost",
            size: "iconSm",
            disabled: busy,
            onPress: options.onEditPoll(count)
          })
            .attr("title", "Edit Poll")
            .attr("aria-label", "Edit Poll")
            .children(Icon(h, "pencil").class("size-3.5"))
        ),
        h.h2.class("text-base leading-snug font-semibold tracking-tight")
          .children(poll.question),
        h.div
          .class("mt-2.5 flex flex-wrap items-center gap-1.5")
          .children(
            StatusPill(h, status),
            KindBadge(h, poll.kind),
            optionsLocked
              ? h.span
                .class(badge)
                .attr("title", "Clear Responses to change the options")
                .children(Icon(h, "lock").class("size-3.5"), "Options locked")
              : null
          ),
        h.div
          .class("mt-3.5 flex gap-2")
          .children(
            statusButton,
            h.a
              .class(button("outline"), "flex-1")
              .attr(
                "href",
                AppRoute.Results.href({ params: { pollId: poll.id } })
              )
              .children(Icon(h, "chart").class("size-3.5"), "Results page")
          )
      ),
      h.section
        .class("border-b border-border p-4")
        .children(
          SectionHeading(h, "live results"),
          h.div
            .class("mb-3.5 flex items-baseline gap-2")
            .children(
              h.span.class("font-mono text-[28px] font-medium tracking-tighter")
                .children(String(count)),
              h.span.class("text-subtle-foreground").children(
                count === 1 ? "response" : "responses"
              ),
              status === "active"
                ? h.span
                  .class(
                    "ml-auto inline-flex items-center gap-1.5 font-mono text-xs text-brand"
                  )
                  .children(h.span.class("live-dot"), "live")
                : null
            ),
          Option.match(maybeResults, {
            onNone: () =>
              h.p.class("text-subtle-foreground").children("Loading results…"),
            onSome: (results) => ResultsBody(h, results)
          })
        ),
      h.section.class("border-b border-border p-4").children(
        SectionHeading(h, "audience visibility"),
        SettingSwitch(h, {
          name: "hidden-results",
          label: "Hide results",
          description:
            "The audience and your slides see only the total until you reveal them.",
          checked: poll.resultsVisibility !== "shown",
          disabled: busy,
          onToggle: options.onHiddenResults
        }),
        h.div.class("mt-3.5 flex items-start gap-3").children(
          h.div.class("flex-1").children(
            h.p.class("font-medium").children("Reveal results"),
            h.p.class("text-xs text-subtle-foreground").children(
              {
                shown: "Results are showing to everyone.",
                hidden: "Show the results to everyone now.",
                revealed:
                  "Revealed. Turning Hide results off and on hides them again."
              }[poll.resultsVisibility]
            )
          ),
          ActionButton(h, {
            variant: "outline",
            size: "sm",
            disabled: busy || poll.resultsVisibility !== "hidden",
            onPress: options.onRevealResults
          }).children(Icon(h, "eye").class("size-3.5"), "Reveal")
        )
      ),
      h.section
        .class("m-4 overflow-hidden rounded-lg border border-destructive/35")
        .children(
          h.h3
            .class(
              "eyebrow border-b border-destructive/35 px-3 py-2 font-normal text-destructive"
            )
            .children("danger zone"),
          count > 0
            ? destructive({
              confirmation: Confirmation.ClearResponses({
                pollId: poll.id,
                question: poll.question,
                responseCount: count
              }),
              title: "Clear Responses",
              detail: `Removes ${
                responseCountLabel(count).toLowerCase()
              }. This can't be undone.`,
              text: "Clear…"
            })
            : null,
          destructive({
            confirmation: Confirmation.DeletePoll({
              pollId: poll.id,
              question: poll.question,
              responseCount: count
            }),
            title: "Delete Poll",
            detail: "Removes the Poll and its Responses.",
            text: "Delete…"
          })
        )
    )
}

/** Bars for Multiple Choice, sized words for a Word Cloud, or a note while results are hidden. */
const ResultsBody = <M>(h: Html.H<M>, results: ResultsSnapshot) => {
  if (results.hidden) {
    return h.div
      .class(
        "flex items-center gap-2 rounded-md border border-dashed border-border-strong px-3 py-2.5 text-muted-foreground"
      )
      .children(
        Icon(h, "eyeOff").class("size-3.5 text-hidden"),
        "Results are hidden. Only the total is showing."
      )
  }

  return results.kind === "wordCloud"
    ? WordCloudBody(h, results)
    : MultipleChoiceBody(h, results)
}

const WordCloudBody = <M>(h: Html.H<M>, results: ResultsSnapshot) => {
  const most = Math.max(
    1,
    ...Array.map(results.entries, (entry) => entry.count)
  )

  return Array.match(results.entries, {
    onEmpty: () =>
      h.p.class("text-subtle-foreground").children("No entries yet."),
    onNonEmpty: (entries) =>
      h.ul.class("flex flex-wrap items-baseline gap-x-3 gap-y-1").children(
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
}

const MultipleChoiceBody = <M>(h: Html.H<M>, results: ResultsSnapshot) => {
  const leader = Math.max(
    0,
    ...Array.map(results.options, (option) => option.count ?? 0)
  )

  return h.ol.class("flex flex-col gap-3").children(
    Array.map(results.options, (option) => {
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
                  h.span.class("ml-2 text-subtle-foreground").children(
                    `${percent(optionCount, results.total)}%`
                  )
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
}
