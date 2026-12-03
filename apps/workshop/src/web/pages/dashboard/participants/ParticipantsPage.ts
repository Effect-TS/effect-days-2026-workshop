import { AppShell } from "#components/AppShell"
import { Icon } from "#components/Icon"
import { latestValue, matchLoadable, refreshFailure, StaleBanner } from "#components/Loadable"
import { button } from "#components/Styles"
import { ActionResult } from "#domain/ActionResult"
import { Theme } from "#domain/Theme"
import { GetParticipants } from "#queries/GetParticipants"
import { GetPresentations } from "#queries/GetPresentations"
import { GetPresenter } from "#queries/GetPresenter"
import { GetResults } from "#queries/GetResults"
import { ParticipantId, type ParticipantSummary } from "@workshop/domain"
import { Effect, Layer, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { makeApiClient, toActionResult } from "../../../api/ApiClient.ts"
import { annotated, Attr } from "../../../telemetry/Spans.ts"
import { ThemeStorage } from "../../../theme/services/ThemeStorage.ts"

/** Deletes a Participant's Responses and refuses any more from them. Results views update over their live streams. */
class RemoveParticipant extends Command.Service<RemoveParticipant>()("participants/RemoveParticipant", {
  args: { participantId: ParticipantId },
  success: ActionResult,
  invalidates: () => [GetParticipants, GetPresentations, GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeApiClient

      return ({ participantId }) =>
        client.facilitator
          .removeParticipant({ params: { participantId } })
          .pipe(toActionResult, annotated({ [Attr.participantId]: participantId }))
    })
  )
}

class ToggleTheme extends Command.Service<ToggleTheme>()("participants/ToggleTheme", {
  args: {},
  success: Theme
}) {
  static readonly layer = this.toLayer(ThemeStorage.useSync((storage) => () => storage.toggle))
}

const Model = Schema.Struct({
  /** The Participant waiting for the Facilitator to confirm their removal, if any. */
  confirming: Schema.NullOr(Schema.Struct({ participantId: ParticipantId, responseCount: Schema.Int })),
  busy: Schema.Boolean,
  error: Schema.NullOr(Schema.String)
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  ClickedRemove: { participantId: ParticipantId, responseCount: Schema.Int },
  ConfirmedRemove: {},
  ClickedCancel: {},
  ClickedDismissError: {},
  ClickedToggleTheme: {},
  CompletedToggleTheme: { theme: Theme },
  CompletedRemove: { result: ActionResult }
})
type Message = typeof Message.Type

/**
 * The Participants who have responded, listed by their anonymous ids (ADR
 * 0004: nothing else is stored about them). Removing one deletes their
 * Responses and refuses any more from that device.
 */
export const ParticipantsPage = Html.component({
  name: "ParticipantsPage",
  model: Model,
  message: Message,
  queries: {
    participants: { query: GetParticipants, args: () => ({}) },
    presentations: { query: GetPresentations, args: () => ({}) }
  }
})
  .make({
    init: (): Model => ({ confirming: null, busy: false, error: null }),
    update: ($, message) => {
      switch (message._tag) {
        case "ClickedRemove":
          return {
            ...$.model,
            error: null,
            confirming: { participantId: message.participantId, responseCount: message.responseCount }
          }
        case "ConfirmedRemove":
          return $.model.confirming === null
            ? $.model
            : $.set({ ...$.model, busy: true, error: null }).run(
              Command.map(
                RemoveParticipant.make({ participantId: $.model.confirming.participantId }),
                (result) => Message.CompletedRemove({ result })
              )
            )
        case "ClickedCancel":
          return { ...$.model, confirming: null }
        case "ClickedDismissError":
          return { ...$.model, error: null }
        case "ClickedToggleTheme":
          return $.run(Command.map(ToggleTheme.make({}), (theme) => Message.CompletedToggleTheme({ theme })))
        case "CompletedToggleTheme":
          return $.model
        case "CompletedRemove":
          return message.result.ok
            ? { ...$.model, busy: false, confirming: null }
            : { ...$.model, busy: false, confirming: null, error: message.result.error }
      }
    },
    view: (h, model) => {
      const now = Date.now()

      const row = (participant: ParticipantSummary) =>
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
                    h.span
                      .class("font-mono text-[12.5px]")
                      .attr("title", participant.id)
                      .children(shortId(participant.id))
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
                .disabled(model.busy)
                .on("click", () =>
                  Message.ClickedRemove({ participantId: participant.id, responseCount: participant.responseCount }))
                .children(Icon(h, "userMinus").class("size-3.5"), "Remove")
            )
          )

      const refreshFailed = refreshFailure(h.queries.participants)

      const list = matchLoadable(h.queries.participants, {
        onLoading: () => h.p.class("text-subtle-foreground").children("Loading…"),
        onFailure: (message) => h.p.class("text-destructive").attr("role", "alert").children(message),
        onValue: (value) =>
          value.length === 0
            ? h.div
              .class(
                "rounded-lg border border-dashed border-border-strong px-6 py-10 text-center text-muted-foreground"
              )
              .children("No one has responded yet. Participants show up here after their first Response.")
            : h.div
              .class("flex flex-col gap-5")
              .children(
                h.div
                  .class("grid grid-cols-2 rounded-lg border border-border bg-card/40 sm:max-w-md")
                  .children(
                    stat(h, "Participants", String(value.length)),
                    stat(
                      h,
                      "Responses",
                      String(value.reduce((sum, participant) => sum + participant.responseCount, 0))
                    )
                  ),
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
                                .children(h.span.class("sr-only").children("Actions"))
                            )
                        ),
                        h.tbody.children(...value.map(row))
                      )
                  )
              )
      })

      const confirming = model.confirming
      const dialog = confirming === null
        ? null
        : h.dialog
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
                  .children(`Remove Participant ${shortId(confirming.participantId)}?`),
                h.p
                  .class("text-muted-foreground")
                  .children(
                    `Their ${
                      confirming.responseCount === 1 ? "Response" : `${confirming.responseCount} Responses`
                    } will be deleted and the results updated. That device can't respond again in this Workshop. This can't be undone.`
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
                    .disabled(model.busy)
                    .children("Remove Participant")
                )
              )
          )

      return h.div.children(
        AppShell(h, {
          section: "participants",
          presentations: latestValue(h.queries.presentations),
          currentPresentationId: null,
          crumbs: ["Participants"],
          onToggleTheme: Message.ClickedToggleTheme(),
          children: [
            refreshFailed === null ? null : StaleBanner(h, refreshFailed),
            h.main.class("hero-glow min-h-0 flex-1 overflow-auto px-7 pt-6 pb-10").children(
              h.div.class("flex max-w-4xl flex-col gap-6").children(
                h.div.children(
                  h.p.class("eyebrow mb-2").children("audience"),
                  h.h1.class("text-[26px] leading-tight font-semibold tracking-tight").children("Participants"),
                  h.p
                    .class("mt-2 max-w-2xl text-muted-foreground")
                    .children(
                      "Participants are anonymous: each device gets a random id when it joins, and nothing else about it is kept. Someone shows up here once they've responded to a Poll."
                    )
                ),
                model.error === null
                  ? null
                  : h.div
                    .class(
                      "flex items-start gap-2.5 rounded-md border border-destructive/35 bg-destructive/10 px-3 py-2.5"
                    )
                    .attr("role", "alert")
                    .children(
                      Icon(h, "alert").class("mt-0.5 text-destructive"),
                      h.p.class("flex-1 text-muted-foreground").children(model.error),
                      h.button
                        .class(button("ghost", "iconSm"))
                        .attr("type", "button")
                        .attr("aria-label", "Dismiss")
                        .on("click", () => Message.ClickedDismissError())
                        .children(Icon(h, "x").class("size-3.5"))
                    ),
                h.hr.class("hairline"),
                list
              )
            )
          ]
        }),
        dialog
      )
    }
  })
  .pipe(Component.provide([
    GetParticipants.layer,
    GetPresentations.layer,
    RemoveParticipant.layer,
    ToggleTheme.layer.pipe(Layer.provide(ThemeStorage.layer))
  ]))

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function stat(h: Html.H<Message>, label: string, value: string) {
  return h.div
    .class("px-4 py-3.5 [&+&]:border-l [&+&]:border-border")
    .children(
      h.div.class("text-xs font-medium text-muted-foreground").children(label),
      h.div.class("mt-1.5 font-mono text-2xl font-medium tracking-tight").children(value)
    )
}

/** The start of a Participant's random id: enough to tell people apart in a workshop-sized list. */
function shortId(id: string): string {
  return id.slice(0, 8)
}

function relativeTime(millis: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - millis) / 1000))
  if (seconds < 60) return "just now"
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  return new Date(millis).toLocaleDateString(undefined, { dateStyle: "medium" })
}
