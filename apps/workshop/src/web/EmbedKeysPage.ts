import { Command, Component, UiSchema } from "@effect/ui"
import { Html } from "@effect/ui/html"
import { type EmbedKey, EmbedKeyId } from "@workshop/domain"
import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { ActionResult, CreateEmbedKey, CreatedEmbedKeyResult, RevokeEmbedKey } from "./Commands.ts"
import { GetEmbedKeys } from "./Queries.ts"

/** The Dashboard page for Embed Keys. */
export const EMBED_KEYS_PATH = "/dashboard/embed-keys"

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
  CompletedCreate: { result: CreatedEmbedKeyResult },
  CompletedRevoke: { result: ActionResult }
})

/**
 * Embed Keys let a Slidev deck's Embeds activate and close their Polls
 * (ADR 0005). A Facilitator creates one here, pastes it once into the
 * presenting browser, and revokes it if it leaks. Keys expire after 24 hours.
 */
export const EmbedKeysPage = Html.component({
  name: "EmbedKeysPage",
  model: Model,
  message: Message,
  queries: {
    embedKeys: { query: GetEmbedKeys, args: () => ({}) }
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
            Command.map(RevokeEmbedKey.make({ embedKeyId: message.embedKeyId }), (result) =>
              Message.CompletedRevoke({ result })
            )
          )
        case "CompletedCreate":
          return message.result.ok
            ? { ...$.model, busy: false, newSecret: message.result.secret }
            : { ...$.model, busy: false, error: message.result.error }
        case "CompletedRevoke":
          return { ...$.model, busy: false, error: message.result.ok ? null : message.result.error }
      }
    },
    view: (h, model) => {
      const disabledAttr = model.busy ? "" : undefined

      const newKey =
        model.newSecret === null
          ? null
          : h.div
              .class("embed-key-secret")
              .children(
                h.p("Copy this key now. It won't be shown again."),
                h.input.class("secret").attr("type", "text").attr("readonly", "").value(model.newSecret)
              )

      const row = (key: EmbedKey) => {
        const status = embedKeyStatus(key, Date.now())
        return h.li.class("embed-key").children(
          h.span.class(`status status-${status.toLowerCase()}`).children(status),
          h.span(`Created ${formatTime(key.createdAt)}, expires ${formatTime(key.expiresAt)}`),
          status === "Active"
            ? h.button
                .class("button danger")
                .attr("type", "button")
                .attr("disabled", disabledAttr)
                .on("click", () => Message.ClickedRevoke({ embedKeyId: key.id }))
                .children("Revoke")
            : null
        )
      }

      const list = AsyncResult.match(h.queries.embedKeys, {
        onInitial: () => h.p("Loading..."),
        onFailure: () => h.p("The API is unavailable."),
        onSuccess: ({ value }) =>
          value.length === 0
            ? h.p.class("notice").children("No Embed Keys yet.")
            : h.ul.class("embed-keys").children(...value.map(row))
      })

      return h.div.class("container").children(
        h.header
          .class("header")
          .children(h.h1("Embed Keys"), h.a.attr("href", "/dashboard").children("Back to the Dashboard")),
        model.error !== null ? h.div.class("error").children(model.error) : null,
        h.section.class("card").children(
          h.p(
            "An Embed Key lets the Embeds in your Slidev deck make their Poll active when you reach its slide. Paste it once into the browser you present from. It expires after 24 hours."
          ),
          h.button
            .class("button")
            .attr("type", "button")
            .attr("disabled", disabledAttr)
            .on("click", () => Message.ClickedCreate())
            .children("Create Embed Key"),
          newKey
        ),
        h.section.class("card").children(h.h2("Keys"), list)
      )
    }
  })
  .pipe(Component.provide([GetEmbedKeys.layer, CreateEmbedKey.layer, RevokeEmbedKey.layer]))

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
