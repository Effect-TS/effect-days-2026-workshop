import { matchLoadable, refreshFailure, staleText } from "#components"
import { type Countdown, percent } from "#domain"
import type {
  EntryResult,
  ParticipantPoll,
  ParticipantSnapshot,
  PollOptionId,
  ResultsSnapshot
} from "@workshop/domain"
import { Array, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Button } from "effect/ui/kit"
import { cardClass, noteClass, questionClass } from "./card.ts"
import { countdownBar, timeIsUp } from "./countdown.ts"
import { ParticipantPageDef, ParticipantPageMessage } from "./definition.ts"

const brandTextClass = "bg-brand text-zinc-900"

const wordCloudQuestionClass =
  "mb-4 text-[30px] leading-[1.05] font-[750] tracking-[-.03em] text-foreground"

const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`

/** Matches how the server stores entries, so a fresh answer finds its entry. */
const normaliseEntry = (text: string): string =>
  text.trim()
    .replace(/\s+/g, " ")
    .toLowerCase()

/** The Participant's own entry, if the results list it yet. */
const ownEntry = (
  entries: ReadonlyArray<EntryResult>,
  maybeText: Option.Option<string>
): Option.Option<EntryResult> =>
  Option.flatMap(maybeText, (text) => {
    const normalised = normaliseEntry(text)
    return Array.findFirst(entries, (entry) => entry.text === normalised)
  })

const quoted = (text: string): string => `“${text}”`

const optionBars = ParticipantPageDef.fragment((
  h,
  { maybeChosen, results }: {
    readonly results: ResultsSnapshot
    readonly maybeChosen: Option.Option<PollOptionId>
  }
) =>
  h.ol
    .class("flex flex-col gap-3.5")
    .children(
      Array.map(results.options, ({ count = 0, id, label }) => {
        const share = percent(count, results.total)
        const chosen = Option.contains(maybeChosen, id)

        return h.li
          .attr("data-chosen", chosen ? "true" : "false")
          .children(
            h.div
              .class("mb-1.5 flex items-baseline justify-between gap-3")
              .children(
                h.span
                  .class(
                    "flex min-w-0 items-center gap-2 text-[15px] font-medium text-foreground"
                  )
                  .children(
                    h.span
                      .class("min-w-0")
                      .children(label),
                    chosen &&
                      h.span
                        .class(
                          "shrink-0 rounded-[5px] px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-[.06em] uppercase",
                          brandTextClass
                        )
                        .children("Your answer")
                  ),
                h.span
                  .class(
                    "shrink-0 font-mono text-[13px] tabular-nums",
                    chosen ? "text-brand" : "text-muted-foreground"
                  )
                  .children(`${share}%`)
              ),
            h.div
              .class("h-2 overflow-hidden rounded-full bg-muted")
              .attr("aria-hidden", "true")
              .children(
                h.div
                  .class(
                    "h-full rounded-full transition-[width] duration-300",
                    chosen ? "bg-brand" : "bg-muted-foreground"
                  )
                  .attr("style", `width: ${share}%`)
              )
          )
      })
    )
)

const wordHeadline = ParticipantPageDef.fragment((
  h,
  { entries, maybeOwn }: {
    readonly entries: ReadonlyArray<EntryResult>
    readonly maybeOwn: Option.Option<EntryResult>
  }
) =>
  h.p
    .class(questionClass)
    .children(
      Option.match(maybeOwn, {
        onNone: () => `${plural(entries.length, "word", "words")} so far`,
        onSome: (entry) => {
          const others = entry.count - 1

          return others === 0
            ? [
              "You're the ",
              h.b
                .class("text-brand")
                .children("only one"),
              ` who said ${quoted(entry.text)}`
            ]
            : [
              h.b
                .class("text-brand")
                .children(plural(others, "other", "others")),
              ` also said ${quoted(entry.text)}`
            ]
        }
      })
    )
)

const wordChips = ParticipantPageDef.fragment((
  h,
  { entries, maybeOwn }: {
    readonly entries: ReadonlyArray<EntryResult>
    readonly maybeOwn: Option.Option<EntryResult>
  }
) =>
  Array.isReadonlyArrayEmpty(entries)
    ? h.p
      .class(noteClass)
      .children("No entries yet.")
    : h.ul
      .class("flex flex-wrap gap-1.5")
      .children(
        Array.map(entries, (entry) => {
          const own = Option.contains(maybeOwn, entry)

          return h.li
            .class(
              "rounded-full px-2.5 py-[5px] text-[13px]",
              own
                ? `${brandTextClass} font-bold`
                : "bg-muted text-muted-foreground"
            )
            .attr("data-own", own ? "true" : "false")
            .children(`${entry.text} · ${entry.count}`)
        })
      )
)

const wordStanding = ParticipantPageDef.fragment((
  h,
  { maybeText, results }: {
    readonly results: ResultsSnapshot
    readonly maybeText: Option.Option<string>
  }
) => {
  const maybeOwn = ownEntry(results.entries, maybeText)

  return h.div.children(
    wordHeadline(h, { entries: results.entries, maybeOwn }),
    wordChips(h, { entries: results.entries, maybeOwn })
  )
})

const hiddenResults = ParticipantPageDef.fragment((h) =>
  h.div
    .class("rounded-xl border border-dashed border-border-strong px-3.5 py-3")
    .children(
      h.p
        .class("text-[15px] font-semibold text-foreground")
        .children("Results hidden"),
      h.p
        .class("mt-1", noteClass)
        .children("Results show here once the Facilitator reveals them.")
    )
)

const answerResults = ParticipantPageDef.fragment((
  h,
  { results, snapshot }: {
    readonly results: ResultsSnapshot
    readonly snapshot: ParticipantSnapshot
  }
) => {
  const maybeResponse = Option.fromNullishOr(snapshot.response).pipe(
    Option.filter((response) => response.pollId === results.pollId)
  )

  if (results.hidden) {
    return hiddenResults(h)
  } else if (results.kind === "wordCloud") {
    return wordStanding(h, {
      results,
      maybeText: Option.flatMapNullishOr(
        maybeResponse,
        (response) => response.text
      )
    })
  } else {
    return optionBars(h, {
      results,
      maybeChosen: Option.flatMapNullishOr(
        maybeResponse,
        (response) => response.optionId
      )
    })
  }
})

const changeAnswerButton = ParticipantPageDef.fragment((
  h,
  onPress: ParticipantPageMessage
) =>
  Button(h, { onPress })
    .class(
      "shrink-0 cursor-pointer rounded-[10px] border border-border-strong bg-transparent px-3.5 py-2 text-[13px] font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-45"
    )
    .children("Change answer")
)

export const resultsCard = ParticipantPageDef.fragment((
  h,
  { maybeCountdown, poll, snapshot }: {
    readonly poll: ParticipantPoll
    readonly snapshot: ParticipantSnapshot
    readonly maybeCountdown: Option.Option<Countdown>
  }
) => {
  const maybeRefreshFailure = refreshFailure(h.queries.results)
  const maybeTotal = AsyncResult.value(h.queries.results).pipe(
    Option.flatten,
    Option.map((results) => results.total)
  )

  return h.div
    .class(cardClass)
    .children(
      Option.isSome(maybeCountdown) && countdownBar(h, maybeCountdown.value),
      // A Word Cloud's question leads; its headline reads like a title below it.
      h.h2
        .class(
          poll.kind === "wordCloud" ? wordCloudQuestionClass : questionClass
        )
        .children(poll.question),
      matchLoadable(h.queries.results, {
        onLoading: () =>
          h.p
            .class(noteClass)
            .children("Loading results..."),
        onFailure: (message) =>
          h.p
            .class("text-[13px] text-destructive")
            .attr("role", "alert")
            .children(message),
        onValue: Option.match({
          onNone: () =>
            h.p
              .class(noteClass)
              .children("This Poll's results aren't available."),
          onSome: (results) => answerResults(h, { results, snapshot })
        })
      }),
      Option.isSome(maybeRefreshFailure) &&
        h.p
          .class("mt-3", noteClass)
          .attr("role", "status")
          .children(staleText(maybeRefreshFailure.value)),
      h.div
        .class("mt-4 flex items-center justify-between gap-3")
        .children(
          h.span
            .class("font-mono text-[12px] text-subtle-foreground tabular-nums")
            .children(
              Option.isSome(maybeTotal)
                ? plural(maybeTotal.value, "response", "responses")
                : ""
            ),
          !timeIsUp(maybeCountdown) &&
            changeAnswerButton(
              h,
              ParticipantPageMessage.ClickedChangeAnswer({ pollId: poll.id })
            )
        )
    )
})
