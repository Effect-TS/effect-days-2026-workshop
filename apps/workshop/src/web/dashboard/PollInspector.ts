import type { Html } from "effect/ui/html"
import { livePollSnippet, resultsPath, type Poll, type Presentation, type ResultsSnapshot } from "@workshop/domain"
import { Icon } from "../ui/Icon.ts"
import { badge, button } from "../ui/Styles.ts"
import {
  liveCount,
  liveStatus,
  Message,
  type Model,
  type PendingConfirmation,
  percent,
  responseCountLabel,
  swap
} from "./Model.ts"
import { KindBadge, SectionHeading, StatusPill } from "./Parts.ts"

/**
 * The selected Poll in full: live results, Hidden Results, the Slidev
 * snippet, its place in the order and the destructive actions.
 */
export const PollInspector = (
  h: Html.H<Message>,
  options: { readonly presentation: Presentation; readonly poll: Poll; readonly model: Model }
) => {
  const { presentation, poll, model } = options
  const status = liveStatus(poll, model)
  const count = liveCount(poll, model)
  const index = presentation.polls.findIndex((p) => p.id === poll.id)
  const pollIds = presentation.polls.map((p) => p.id)
  const results = model.inspected !== null && model.inspected.pollId === poll.id ? model.inspected : null
  const optionsLocked = poll.kind === "multipleChoice" && count > 0
  const snippet = livePollSnippet(location.origin, poll.id)

  const move = (to: number, icon: "arrowUp" | "arrowDown", text: string) =>
    h.button
      .class(button("ghost", "iconSm"))
      .attr("type", "button")
      .attr("title", text)
      .attr("aria-label", text)
      .disabled(model.busy || to < 0 || to >= pollIds.length)
      .on("click", () =>
        Message.ClickedMovePoll({ presentationId: presentation.id, pollIds: swap(pollIds, index, to) })
      )
      .children(Icon(h, icon).class("size-3.5"))

  const editPoll = Message.ClickedEditPoll({
    poll: {
      id: poll.id,
      presentationId: poll.presentationId,
      kind: poll.kind,
      question: poll.question,
      options: poll.options.map((option) => option.label).join("\n"),
      responseCount: count
    }
  })

  const statusButton =
    status === "active"
      ? h.button
          .class(button("outline"), "flex-1")
          .attr("type", "button")
          .disabled(model.busy)
          .on("click", () => Message.ClickedClosePoll({ pollId: poll.id }))
          .children(Icon(h, "square").class("size-3.5"), "Close Poll")
      : h.button
          .class(button("primary"), "flex-1")
          .attr("type", "button")
          .disabled(model.busy)
          .on("click", () => Message.ClickedActivatePoll({ pollId: poll.id }))
          .children(
            Icon(h, status === "closed" ? "rotate" : "play").class("size-3.5"),
            status === "closed" ? "Reopen" : "Activate"
          )

  const destructive = (pending: PendingConfirmation, title: string, detail: string, text: string) =>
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
        .disabled(model.busy)
        .on("click", () => Message.ClickedDestructive({ pending }))
        .children(text)
    )

  return h.aside
    .class("flex min-h-0 flex-col border-border bg-featured xl:overflow-auto xl:border-l max-xl:border-t")
    .attr("aria-label", "Selected Poll")
    .children(
      h.div.class("border-b border-border bg-featured p-4 xl:sticky xl:top-0 xl:z-10").children(
        h.div.class("mb-2.5 flex items-center gap-1.5 font-mono text-[11.5px] text-subtle-foreground").children(
          h.span.class("flex-1").children(`Poll ${index + 1} of ${pollIds.length}`),
          move(index - 1, "arrowUp", "Move up"),
          move(index + 1, "arrowDown", "Move down"),
          h.button
            .class(button("ghost", "iconSm"))
            .attr("type", "button")
            .attr("title", "Edit Poll")
            .attr("aria-label", "Edit Poll")
            .disabled(model.busy)
            .on("click", () => editPoll)
            .children(Icon(h, "pencil").class("size-3.5"))
        ),
        h.h2.class("text-base leading-snug font-semibold tracking-tight").children(poll.question),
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
              .attr("href", resultsPath(poll.id))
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
              h.span.class("font-mono text-[28px] font-medium tracking-tighter").children(String(count)),
              h.span.class("text-subtle-foreground").children(count === 1 ? "response" : "responses"),
              status === "active"
                ? h.span
                    .class("ml-auto inline-flex items-center gap-1.5 font-mono text-xs text-brand")
                    .children(h.span.class("live-dot"), "live")
                : null
            ),
          results === null ? h.p.class("text-subtle-foreground").children("Loading results…") : resultsBody(h, results)
        ),
      h.section.class("border-b border-border p-4").children(
        SectionHeading(h, "audience visibility"),
        h.div.class("flex items-start gap-3").children(
          h.div
            .class("flex-1")
            .children(
              h.p.class("font-medium").attr("id", "hidden-results-label").children("Hide results"),
              h.p
                .class("text-xs text-subtle-foreground")
                .children("The audience and Embeds see only the total until you reveal them.")
            ),
          h.button
            .class(
              "relative mt-0.5 h-[18px] w-8 shrink-0 cursor-pointer rounded-full transition-colors disabled:opacity-45",
              poll.hiddenResults ? "bg-brand" : "bg-border-strong"
            )
            .attr("type", "button")
            .attr("role", "switch")
            .attr("aria-checked", `${poll.hiddenResults}`)
            .attr("aria-labelledby", "hidden-results-label")
            .disabled(model.busy)
            .on("click", () => Message.ClickedHiddenResults({ pollId: poll.id, hiddenResults: !poll.hiddenResults }))
            .children(
              h.span.class(
                "absolute top-0.5 left-0.5 size-3.5 rounded-full transition-transform",
                poll.hiddenResults ? "translate-x-3.5 bg-background" : "bg-foreground"
              )
            )
        ),
        h.div.class("mt-3.5 flex items-start gap-3").children(
          h.div
            .class("flex-1")
            .children(
              h.p.class("font-medium").children("Reveal results"),
              h.p
                .class("text-xs text-subtle-foreground")
                .children(
                  !poll.hiddenResults
                    ? "Results are showing to everyone."
                    : poll.resultsRevealed
                      ? "Revealed. Turning Hide results off and on hides them again."
                      : "Show the results to everyone now."
                )
            ),
          h.button
            .class(button("outline", "sm"))
            .attr("type", "button")
            .disabled(model.busy || !poll.hiddenResults || poll.resultsRevealed)
            .on("click", () => Message.ClickedRevealResults({ pollId: poll.id }))
            .children(Icon(h, "eye").class("size-3.5"), "Reveal")
        )
      ),
      h.section.class("border-b border-border p-4").children(
        SectionHeading(h, "embed in slidev"),
        h.div
          .class(
            "flex items-center gap-2 rounded-md border border-border bg-background py-2 pr-2 pl-3 font-mono text-[11.5px]"
          )
          .children(
            h.code.class("min-w-0 flex-1 truncate text-brand").attr("title", snippet).children(snippet),
            h.button
              .class(button("outline", "sm"), "font-sans")
              .attr("type", "button")
              .on("click", () => Message.ClickedCopySnippet({ pollId: poll.id, text: snippet }))
              .children(Icon(h, "copy").class("size-3.5"), model.copiedSnippet === poll.id ? "Copied" : "Copy")
          ),
        h.p
          .class("mt-2 text-xs text-subtle-foreground")
          .children("Paste it into a slide. The Embed follows this Poll live.")
      ),
      h.section
        .class("m-4 overflow-hidden rounded-lg border border-destructive/35")
        .children(
          h.h3
            .class("eyebrow border-b border-destructive/35 px-3 py-2 font-normal text-destructive")
            .children("danger zone"),
          count > 0
            ? destructive(
                { action: "clearResponses", pollId: poll.id, question: poll.question, responseCount: count },
                "Clear Responses",
                `Removes ${responseCountLabel(count).toLowerCase()}. This can't be undone.`,
                "Clear…"
              )
            : null,
          destructive(
            { action: "deletePoll", pollId: poll.id, question: poll.question, responseCount: count },
            "Delete Poll",
            "Removes the Poll and its Responses.",
            "Delete…"
          )
        )
    )
}

/** Bars for Multiple Choice, sized words for a Word Cloud, or a note while results are hidden. */
function resultsBody(h: Html.H<Message>, results: ResultsSnapshot) {
  if (results.hidden) {
    return h.div
      .class(
        "flex items-center gap-2 rounded-md border border-dashed border-border-strong px-3 py-2.5 text-muted-foreground"
      )
      .children(Icon(h, "eyeOff").class("size-3.5 text-hidden"), "Results are hidden. Only the total is showing.")
  }
  if (results.kind === "wordCloud") {
    const most = Math.max(1, ...results.entries.map((entry) => entry.count))
    return results.entries.length === 0
      ? h.p.class("text-subtle-foreground").children("No entries yet.")
      : h.ul.class("flex flex-wrap items-baseline gap-x-3 gap-y-1").children(
          ...results.entries.map((entry, i) =>
            h.li
              .key(entry.text)
              .class("font-semibold leading-tight", i === 0 ? "text-brand" : "text-foreground")
              .style({ fontSize: `${(0.85 + (entry.count / most) * 0.9).toFixed(2)}rem` })
              .attr("title", `${entry.text}: ${entry.count}`)
              .children(entry.text)
          )
        )
  }
  const leader = Math.max(0, ...results.options.map((option) => option.count ?? 0))
  return h.ol.class("flex flex-col gap-3").children(
    ...results.options.map((option) => {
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
}
