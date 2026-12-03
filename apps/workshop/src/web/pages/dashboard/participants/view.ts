import {
  actionButton,
  appShell,
  formDialog,
  icon,
  matchLoadable,
  refreshFailure,
  staleBanner
} from "#components"
import { type ActionFailure, actionFailureText } from "#domain"
import type { ParticipantId, ParticipantSummary } from "@workshop/domain"
import { Array, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { RemoveParticipant } from "./commands.ts"
import { ParticipantsPageDef, ParticipantsPageMessage } from "./definition.ts"

const shortId = (id: string): string => id.slice(0, 8)

const relativeTime = (
  millis: number,
  { now }: { readonly now: number }
): string => {
  const seconds = Math.max(0, Math.round((now - millis) / 1000))
  const minutes = Math.round(seconds / 60)
  const hours = Math.round(minutes / 60)

  if (seconds < 60) {
    return "just now"
  } else if (minutes < 60) {
    return `${minutes} min ago`
  } else if (hours < 24) {
    return `${hours} h ago`
  } else {
    return new Date(millis).toLocaleDateString(undefined, {
      dateStyle: "medium"
    })
  }
}

const stat = ParticipantsPageDef.fragment((
  h,
  { label, value }: { readonly label: string; readonly value: string }
) =>
  h.div
    .class("px-4 py-3.5 [&+&]:border-l [&+&]:border-border")
    .children(
      h.div
        .class("text-xs font-medium text-muted-foreground")
        .children(label),
      h.div
        .class("mt-1.5 font-mono text-2xl font-medium tracking-tight")
        .children(value)
    )
)

const participantRow = ParticipantsPageDef.fragment((
  h,
  participant: ParticipantSummary,
  { busy, now }: {
    readonly now: number
    readonly busy: boolean
  }
) =>
  h.tr
    .key(participant.id)
    .class(
      "border-b border-border transition-colors last:border-b-0 hover:bg-muted/45"
    )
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
                .children(
                  participant.id
                    .slice(0, 2)
                    .toUpperCase()
                ),
              h.span
                .class("font-mono text-[12.5px]")
                .attr("title", participant.id)
                .children(shortId(participant.id))
            )
        ),
      h.td
        .class("py-3 pr-3 text-right font-mono text-[12.5px]")
        .children(String(participant.responseCount)),
      h.td
        .class("py-3 pr-3 text-muted-foreground")
        .attr("title", new Date(participant.lastActiveAt).toLocaleString())
        .children(relativeTime(participant.lastActiveAt, { now })),
      h.td
        .class("w-px py-3 pr-3 text-right whitespace-nowrap")
        .children(
          actionButton(h, {
            variant: "danger",
            size: "sm",
            disabled: busy,
            onPress: ParticipantsPageMessage.ClickedRemove({
              participantId: participant.id,
              responseCount: participant.responseCount
            })
          }).children(icon(h, "userMinus").class("size-3.5"), "Remove")
        )
    )
)

const participantsTable = ParticipantsPageDef.fragment((
  h,
  participants: ReadonlyArray<ParticipantSummary>,
  context: { readonly now: number; readonly busy: boolean }
) =>
  h.div
    .class("flex flex-col gap-5")
    .children(
      h.div
        .class(
          "grid grid-cols-2 rounded-lg border border-border bg-card/40 sm:max-w-md"
        )
        .children(
          stat(h, {
            label: "Participants",
            value: String(participants.length)
          }),
          stat(h, {
            label: "Responses",
            value: String(
              Array.reduce(participants, 0, (sum, participant) =>
                sum + participant.responseCount)
            )
          })
        ),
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
                      .children("Participant"),
                    h.th
                      .class("py-2.5 pr-3 text-right font-normal")
                      .attr("scope", "col")
                      .children("Responses"),
                    h.th
                      .class("py-2.5 pr-3 text-left font-normal")
                      .attr("scope", "col")
                      .children("Last active"),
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
                Array.map(participants, (participant) =>
                  participantRow(h, participant, context))
              )
            )
        )
    )
)

const removeDialog = ParticipantsPageDef.fragment((h, { busy, confirming }: {
  readonly confirming: {
    readonly participantId: ParticipantId
    readonly responseCount: number
  }
  readonly busy: boolean
}) =>
  formDialog(h, {
    key: "remove",
    role: "alert",
    title: `Remove Participant ${shortId(confirming.participantId)}?`,
    submit: "Remove Participant",
    variant: "danger",
    focusSubmit: true,
    busy,
    onSubmit: ParticipantsPageMessage.SubmittedRemoveForm(),
    onClose: ParticipantsPageMessage.RequestedCloseRemoveDialog(),
    body: (dialog) => [
      dialog
        .description(h.p.class("text-muted-foreground"))
        .children(
          `Their ${
            confirming.responseCount === 1
              ? "Response"
              : `${confirming.responseCount} Responses`
          } will be deleted and the results updated. That device can't respond again in this Workshop. This can't be undone.`
        )
    ]
  })
)

const failureAlert = ParticipantsPageDef.fragment((
  h,
  failure: ActionFailure
) =>
  h.div
    .class(
      "flex items-start gap-2.5 rounded-md border border-destructive/35 bg-destructive/10 px-3 py-2.5"
    )
    .attr("role", "alert")
    .children(
      icon(h, "alert").class("mt-0.5 text-destructive"),
      h.p
        .class("flex-1 text-muted-foreground")
        .children(actionFailureText(failure)),
      actionButton(h, {
        variant: "ghost",
        size: "iconSm",
        onPress: ParticipantsPageMessage.ClickedDismissError()
      })
        .attr("aria-label", "Dismiss")
        .children(icon(h, "x").class("size-3.5"))
    )
)

const intro = ParticipantsPageDef.fragment((h) =>
  h.div.children(
    h.p
      .class("eyebrow mb-2")
      .children("audience"),
    h.h1
      .class("text-[26px] leading-tight font-semibold tracking-tight")
      .children("Participants"),
    h.p
      .class("mt-2 max-w-2xl text-muted-foreground")
      .children(
        "Participants are anonymous: each device gets a random id when it joins, and nothing else about it is kept. Someone shows up here once they've responded to a Poll."
      )
  )
)

export const view = ParticipantsPageDef.view((h, model) => {
  const busy = h.isRunning(RemoveParticipant)

  const list = matchLoadable(h.queries.participants, {
    onLoading: () =>
      h.p
        .class("text-subtle-foreground")
        .children("Loading…"),
    onFailure: (message) =>
      h.p
        .class("text-destructive")
        .attr("role", "alert")
        .children(message),
    onValue: Array.match({
      onEmpty: () =>
        h.div
          .class(
            "rounded-lg border border-dashed border-border-strong px-6 py-10 text-center text-muted-foreground"
          )
          .children(
            "No one has responded yet. Participants show up here after their first Response."
          ),
      onNonEmpty: (participants) =>
        Option.match(model.maybeNow, {
          onNone: () =>
            h.p
              .class("text-subtle-foreground")
              .children("Loading…"),
          onSome: (now) => participantsTable(h, participants, { now, busy })
        })
    })
  })

  return h.div.children(
    appShell(h, {
      section: "participants",
      maybePresentations: AsyncResult.value(h.queries.presentations),
      maybeCurrentPresentationId: Option.none(),
      crumbs: ["Participants"],
      onToggleTheme: ParticipantsPageMessage.ClickedToggleTheme(),
      children: [
        staleBanner(h, refreshFailure(h.queries.participants)),
        h.main
          .class("hero-glow min-h-0 flex-1 overflow-auto px-7 pt-6 pb-10")
          .children(
            h.div
              .class("flex max-w-4xl flex-col gap-6")
              .children(
                intro(h),
                Option.isSome(model.maybeFailure) &&
                  failureAlert(h, model.maybeFailure.value),
                h.hr.class("hairline"),
                list
              )
          )
      ]
    }),
    Option.isSome(model.maybeConfirming) &&
      removeDialog(h, { confirming: model.maybeConfirming.value, busy })
  )
})
