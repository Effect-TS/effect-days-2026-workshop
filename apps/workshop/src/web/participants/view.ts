import type { ParticipantSummary } from "@workshop/domain"
import { Array, Option } from "effect"
import { appShell } from "../ui/AppShell.ts"
import { icon } from "../ui/Icon.ts"
import { latestValue, matchLoadable, refreshFailure, staleBanner } from "../ui/Loadable.ts"
import { button } from "../ui/Styles.ts"
import { type ConfirmingRemoval, Message, type Model, ParticipantsPageDef, Removal } from "./definition.ts"

/** What a Participant's row needs besides the Participant: the time to measure from, and whether a removal is running. */
interface RowContext {
  readonly now: number
  readonly busy: boolean
}

const intro = ParticipantsPageDef.fragment((h) =>
  h.div.children(
    h.p.class("eyebrow mb-2").children("audience"),
    h.h1.class("text-[26px] leading-tight font-semibold tracking-tight").children("Participants"),
    h.p
      .class("mt-2 max-w-2xl text-muted-foreground")
      .children(
        "Participants are anonymous: each device gets a random id when it joins, and nothing else about it is kept. Someone shows up here once they've responded to a Poll."
      )
  )
)

const errorAlert = ParticipantsPageDef.fragment((h, error: string) =>
  h.div
    .class("flex items-start gap-2.5 rounded-md border border-destructive/35 bg-destructive/10 px-3 py-2.5")
    .attr("role", "alert")
    .children(
      icon(h, "alert").class("mt-0.5 text-destructive"),
      h.p.class("flex-1 text-muted-foreground").children(error),
      h.button
        .class(button("ghost", "iconSm"))
        .attr("type", "button")
        .attr("aria-label", "Dismiss")
        .on("click", () => Message.ClickedDismissError())
        .children(icon(h, "x").class("size-3.5"))
    )
)

const stat = ParticipantsPageDef.fragment((h, label: string, value: string) =>
  h.div
    .class("px-4 py-3.5 [&+&]:border-l [&+&]:border-border")
    .children(
      h.div.class("text-xs font-medium text-muted-foreground").children(label),
      h.div.class("mt-1.5 font-mono text-2xl font-medium tracking-tight").children(value)
    )
)

const statsStrip = ParticipantsPageDef.fragment((h, participants: ReadonlyArray<ParticipantSummary>) =>
  h.div
    .class("grid grid-cols-2 rounded-lg border border-border bg-card/40 sm:max-w-md")
    .children(
      stat(h, "Participants", String(participants.length)),
      stat(h, "Responses", String(Array.reduce(participants, 0, (sum, participant) => sum + participant.responseCount)))
    )
)

const participantRow = ParticipantsPageDef.fragment((h, participant: ParticipantSummary, { now, busy }: RowContext) =>
  h.tr
    .key(participant.id)
    .class("border-b border-border transition-colors last:border-b-0 hover:bg-muted/45")
    .children(
      h.td
        .class("py-3 pr-3 pl-4")
        .children(
          h.div
            .class("flex items-center gap-2.5")
            .children(
              h.span
                .class(
                  "grid size-7 shrink-0 place-items-center rounded-full border border-border-strong font-mono text-[10px] text-muted-foreground"
                )
                .attr("aria-hidden", "true")
                .children(participant.id.slice(0, 2).toUpperCase()),
              h.span.class("font-mono text-[12.5px]").attr("title", participant.id).children(shortId(participant.id))
            )
        ),
      h.td.class("py-3 pr-3 text-right font-mono text-[12.5px]").children(String(participant.responseCount)),
      h.td
        .class("py-3 pr-3 text-muted-foreground")
        .attr("title", new Date(participant.lastActiveAt).toLocaleString())
        .children(relativeTime(participant.lastActiveAt, now)),
      h.td.class("w-px py-3 pr-3 text-right whitespace-nowrap").children(
        h.button
          .class(button("danger", "sm"))
          .attr("type", "button")
          .disabled(busy)
          .on("click", () =>
            Message.ClickedRemove({ participantId: participant.id, responseCount: participant.responseCount })
          )
          .children(icon(h, "userMinus").class("size-3.5"), "Remove")
      )
    )
)

const participantsTable = ParticipantsPageDef.fragment(
  (h, participants: ReadonlyArray<ParticipantSummary>, row: RowContext) =>
    h.div
      .class("overflow-hidden rounded-lg border border-border bg-card/30")
      .children(
        h.table
          .class("w-full border-collapse")
          .children(
            h.thead.children(
              h.tr
                .class("border-b border-border font-mono text-[11px] text-subtle-foreground")
                .children(
                  h.th.class("py-2.5 pr-3 pl-4 text-left font-normal").attr("scope", "col").children("Participant"),
                  h.th.class("py-2.5 pr-3 text-right font-normal").attr("scope", "col").children("Responses"),
                  h.th.class("py-2.5 pr-3 text-left font-normal").attr("scope", "col").children("Last active"),
                  h.th.class("py-2.5 pr-3").attr("scope", "col").children(h.span.class("sr-only").children("Actions"))
                )
            ),
            h.tbody.children(...participants.map((participant) => participantRow(h, participant, row)))
          )
      )
)

const loadingText = ParticipantsPageDef.fragment((h) => h.p.class("text-subtle-foreground").children("Loading…"))

const noParticipants = ParticipantsPageDef.fragment((h) =>
  h.div
    .class("rounded-lg border border-dashed border-border-strong px-6 py-10 text-center text-muted-foreground")
    .children("No one has responded yet. Participants show up here after their first Response.")
)

const participantsList = ParticipantsPageDef.fragment((h, model: Model) =>
  matchLoadable(h.queries.participants, {
    onLoading: () => loadingText(h),
    onFailure: (message) => h.p.class("text-destructive").attr("role", "alert").children(message),
    onValue: (participants) =>
      Array.match(participants, {
        onEmpty: () => noParticipants(h),
        onNonEmpty: (participants) =>
          h.div.class("flex flex-col gap-5").children(
            statsStrip(h, participants),
            Option.match(model.maybeNow, {
              onNone: () => loadingText(h),
              onSome: (now) => participantsTable(h, participants, { now, busy: model.busy })
            })
          )
      })
  })
)

const removeDialog = ParticipantsPageDef.fragment(
  (h, { participantId, responseCount }: ConfirmingRemoval, busy: boolean) =>
    h.dialog
      .modal(true)
      .attr("aria-labelledby", "remove-title")
      .class(
        "m-auto w-[min(440px,calc(100vw-32px))] rounded-xl border border-border bg-card p-0 font-sans text-[13px] text-foreground shadow-2xl"
      )
      .on("cancel", () => Message.ClickedCancel())
      .children(
        h.form
          .class("flex flex-col gap-4 p-5")
          .on("submit", () => Message.ConfirmedRemove())
          .children(
            h.h2
              .attr("id", "remove-title")
              .class("text-base font-semibold tracking-tight")
              .children(`Remove Participant ${shortId(participantId)}?`),
            h.p
              .class("text-muted-foreground")
              .children(
                `Their ${responseCount === 1 ? "Response" : `${responseCount} Responses`} will be deleted and the results updated. That device can't respond again in this Workshop. This can't be undone.`
              ),
            h.div.class("mt-1 flex justify-end gap-2").children(
              h.button
                .class(button("ghost"))
                .attr("type", "button")
                .on("click", () => Message.ClickedCancel())
                .children("Cancel"),
              h.button
                .class(button("danger"))
                .attr("type", "submit")
                .attr("autofocus", "")
                .disabled(busy)
                .children("Remove Participant")
            )
          )
      )
)

export const view = ParticipantsPageDef.view((h, model) =>
  h.div.children(
    appShell(h, {
      section: "participants",
      maybePresentations: latestValue(h.queries.presentations),
      maybeCurrentPresentationId: Option.none(),
      crumbs: ["Participants"],
      onToggleTheme: Message.ClickedToggleTheme(),
      children: [
        Option.match(refreshFailure(h.queries.participants), {
          onNone: () => null,
          onSome: (message) => staleBanner(h, message)
        }),
        h.main.class("hero-glow min-h-0 flex-1 overflow-auto px-7 pt-6 pb-10").children(
          h.div.class("flex max-w-4xl flex-col gap-6").children(
            intro(h),
            Removal.match(model.removal, {
              Idle: () => null,

              Confirming: () => null,

              Failed: ({ error }) => errorAlert(h, error)
            }),
            h.hr.class("hairline"),
            participantsList(h, model)
          )
        )
      ]
    }),
    Removal.match(model.removal, {
      Idle: () => null,

      Confirming: (confirming) => removeDialog(h, confirming, model.busy),

      Failed: () => null
    })
  )
)

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** The start of a Participant's random id: enough to tell people apart in a workshop-sized list. */
function shortId(id: string): string {
  return id.slice(0, 8)
}

function relativeTime(millis: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - millis) / 1000))
  if (seconds < 60) {
    return "just now"
  }

  const minutes = Math.round(seconds / 60)
  if (minutes < 60) {
    return `${minutes} min ago`
  }

  const hours = Math.round(minutes / 60)
  if (hours < 24) {
    return `${hours} h ago`
  }

  return new Date(millis).toLocaleDateString(undefined, { dateStyle: "medium" })
}
