import { AppShell } from "#components/AppShell"
import { Icon } from "#components/Icon"
import { latestValue, matchLoadable, refreshFailure, StaleBanner } from "#components/Loadable"
import { button, input } from "#components/Styles"
import { ActionResult } from "#domain/ActionResult"
import { Theme } from "#domain/Theme"
import { GetEmbedKeys } from "#queries/GetEmbedKeys"
import { GetPresentations } from "#queries/GetPresentations"
import { type EmbedKey, EmbedKeyId } from "@workshop/domain"
import { Effect, Layer, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { errorMessage, makeApiClient, toActionResult } from "../../../api/ApiClient.ts"
import { annotated, withOutcome } from "../../../telemetry/Spans.ts"
import { ThemeStorage } from "../../../theme/services/ThemeStorage.ts"

/** The plain secret of a new Embed Key, which the server returns only once, or the error. */
const CreatedEmbedKeyResult = Schema.Union([
  Schema.Struct({ ok: Schema.Literal(true), secret: Schema.String }),
  Schema.Struct({ ok: Schema.Literal(false), error: Schema.String })
])
type CreatedEmbedKeyResult = typeof CreatedEmbedKeyResult.Type

class CreateEmbedKey extends Command.Service<CreateEmbedKey>()("embed-keys/CreateEmbedKey", {
  args: {},
  success: CreatedEmbedKeyResult,
  invalidates: () => [GetEmbedKeys]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeApiClient

      return () =>
        client.facilitator.createEmbedKey().pipe(
          withOutcome,
          Effect.match({
            onSuccess: (created): CreatedEmbedKeyResult => ({ ok: true, secret: created.secret }),
            onFailure: (error): CreatedEmbedKeyResult => ({ ok: false, error: errorMessage(error) })
          })
        )
    })
  )
}

class RevokeEmbedKey extends Command.Service<RevokeEmbedKey>()("embed-keys/RevokeEmbedKey", {
  args: { embedKeyId: EmbedKeyId },
  success: ActionResult,
  invalidates: () => [GetEmbedKeys]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeApiClient

      return ({ embedKeyId }) =>
        client.facilitator
          .revokeEmbedKey({ params: { embedKeyId } })
          .pipe(toActionResult, annotated({ "workshop.embed_key.id": embedKeyId }))
    })
  )
}

class ToggleTheme extends Command.Service<ToggleTheme>()("embed-keys/ToggleTheme", {
  args: {},
  success: Theme
}) {
  static readonly layer = this.toLayer(ThemeStorage.useSync((storage) => () => storage.toggle))
}

const Model = Schema.Struct({
  /** The plain secret of the key just created. It is shown once and gone after leaving the page. */
  newSecret: Schema.NullOr(Schema.String),
  busy: Schema.Boolean,
  error: Schema.NullOr(Schema.String)
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  ClickedCreate: {},
  ClickedRevoke: { embedKeyId: EmbedKeyId },
  ClickedToggleTheme: {},
  CompletedToggleTheme: { theme: Theme },
  CompletedCreate: { result: CreatedEmbedKeyResult },
  CompletedRevoke: { result: ActionResult }
})

/**
 * Embed Keys let a Slidev deck activate and close its Polls and show the
 * join QR code (ADR 0005). A Facilitator creates one here, pastes it once into the
 * presenting browser, and revokes it if it leaks. Keys expire after 24 hours.
 */
export const EmbedKeysPage = Html.component({
  name: "EmbedKeysPage",
  model: Model,
  message: Message,
  queries: {
    embedKeys: { query: GetEmbedKeys, args: () => ({}) },
    presentations: { query: GetPresentations, args: () => ({}) }
  }
})
  .make({
    init: (): Model => ({ newSecret: null, busy: false, error: null }),
    update: ($, message) => {
      switch (message._tag) {
        case "ClickedCreate":
          return $.set({ ...$.model, busy: true, error: null, newSecret: null }).run(
            Command.map(CreateEmbedKey.make({}), (result) => Message.CompletedCreate({ result }))
          )
        case "ClickedRevoke":
          return $.set({ ...$.model, busy: true, error: null }).run(
            Command.map(
              RevokeEmbedKey.make({ embedKeyId: message.embedKeyId }),
              (result) => Message.CompletedRevoke({ result })
            )
          )
        case "ClickedToggleTheme":
          return $.run(Command.map(ToggleTheme.make({}), (theme) => Message.CompletedToggleTheme({ theme })))
        case "CompletedToggleTheme":
          return $.model
        case "CompletedCreate":
          return message.result.ok
            ? { ...$.model, busy: false, newSecret: message.result.secret }
            : { ...$.model, busy: false, error: message.result.error }
        case "CompletedRevoke":
          return { ...$.model, busy: false, error: message.result.ok ? null : message.result.error }
      }
    },
    view: (h, model) => {
      const row = (key: EmbedKey) => {
        const status = embedKeyStatus(key, Date.now())
        return h.tr
          .key(String(key.id))
          .class("border-b border-border last:border-b-0")
          .children(
            h.td
              .class("py-3 pr-3 pl-4")
              .children(
                h.span
                  .class(
                    "inline-flex h-[22px] items-center gap-1.5 rounded-sm px-2 font-mono text-[11px]",
                    status === "Active" ? "bg-brand/15 text-brand" : "bg-muted text-subtle-foreground"
                  )
                  .children(h.span.class("size-1.5 rounded-full bg-current"), status)
              ),
            h.td.class("py-3 pr-3 font-mono text-xs text-muted-foreground").children(`#${key.id}`),
            h.td.class("py-3 pr-3 text-muted-foreground").children(formatTime(key.createdAt)),
            h.td.class("py-3 pr-3 text-muted-foreground").children(formatTime(key.expiresAt)),
            h.td.class("w-px py-3 pr-3 text-right whitespace-nowrap").children(
              status === "Active"
                ? h.button
                  .class(button("danger", "sm"))
                  .attr("type", "button")
                  .disabled(model.busy)
                  .on("click", () => Message.ClickedRevoke({ embedKeyId: key.id }))
                  .children("Revoke")
                : null
            )
          )
      }

      const refreshFailed = refreshFailure(h.queries.embedKeys)

      const keys = matchLoadable(h.queries.embedKeys, {
        onLoading: () => h.p.class("text-subtle-foreground").children("Loading…"),
        onFailure: (message) => h.p.class("text-destructive").attr("role", "alert").children(message),
        onValue: (value) =>
          value.length === 0
            ? h.div
              .class(
                "rounded-lg border border-dashed border-border-strong px-6 py-10 text-center text-muted-foreground"
              )
              .children("No Embed Keys yet.")
            : h.div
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
                            .children("Status"),
                          h.th.class("py-2.5 pr-3 text-left font-normal").attr("scope", "col").children("Key"),
                          h.th.class("py-2.5 pr-3 text-left font-normal").attr("scope", "col").children("Created"),
                          h.th.class("py-2.5 pr-3 text-left font-normal").attr("scope", "col").children("Expires"),
                          h.th
                            .class("py-2.5 pr-3")
                            .attr("scope", "col")
                            .children(h.span.class("sr-only").children("Actions"))
                        )
                    ),
                    h.tbody.children(...value.map(row))
                  )
              )
      })

      return AppShell(h, {
        section: "embedKeys",
        presentations: latestValue(h.queries.presentations),
        currentPresentationId: null,
        crumbs: ["Embed Keys"],
        onToggleTheme: Message.ClickedToggleTheme(),
        actions: [
          h.button
            .class(button("primary"))
            .attr("type", "button")
            .disabled(model.busy)
            .on("click", () => Message.ClickedCreate())
            .children(Icon(h, "plus").class("size-3.5"), "Create Embed Key")
        ],
        children: [
          refreshFailed === null ? null : StaleBanner(h, refreshFailed),
          h.main
            .class("hero-glow min-h-0 flex-1 overflow-auto px-7 pt-6 pb-10")
            .children(
              h.div
                .class("flex max-w-4xl flex-col gap-6")
                .children(
                  h.div.children(
                    h.p.class("eyebrow mb-2").children("slidev"),
                    h.h1.class("text-[26px] leading-tight font-semibold tracking-tight").children("Embed Keys"),
                    h.p
                      .class("mt-2 max-w-2xl text-muted-foreground")
                      .children(
                        "An Embed Key lets your Slidev deck make a Poll active when you reach its slide, and show the join QR code. Paste it once on the deck's setup slide, in the browser you present from. It expires after 24 hours."
                      )
                  ),
                  model.error === null
                    ? null
                    : h.div
                      .class(
                        "flex items-start gap-2.5 rounded-md border border-destructive/35 bg-destructive/10 px-3 py-2.5 text-muted-foreground"
                      )
                      .attr("role", "alert")
                      .children(Icon(h, "alert").class("mt-0.5 text-destructive"), model.error),
                  model.newSecret === null
                    ? null
                    : h.div
                      .class("flex flex-col gap-2 rounded-lg border border-brand/40 bg-brand/10 p-4")
                      .children(
                        h.p.class("font-medium").children("Copy this key now. It won't be shown again."),
                        h.input
                          .class(input, "font-mono")
                          .attr("type", "text")
                          .attr("readonly", "")
                          .attr("aria-label", "New Embed Key")
                          .value(model.newSecret)
                      ),
                  h.hr.class("hairline"),
                  h.section
                    .class("flex flex-col gap-3")
                    .children(h.h2.class("text-[15px] font-semibold tracking-tight").children("Keys"), keys)
                )
            )
        ]
      })
    }
  })
  .pipe(
    Component.provide([
      GetEmbedKeys.layer,
      GetPresentations.layer,
      CreateEmbedKey.layer,
      RevokeEmbedKey.layer,
      ToggleTheme.layer.pipe(Layer.provide(ThemeStorage.layer))
    ])
  )

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function embedKeyStatus(key: EmbedKey, now: number): "Active" | "Expired" | "Revoked" {
  if (key.revokedAt !== null) return "Revoked"
  return now < key.expiresAt ? "Active" : "Expired"
}

function formatTime(millis: number): string {
  return new Date(millis).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}
