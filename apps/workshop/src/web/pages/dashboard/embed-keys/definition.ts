import { ActionFailure } from "#domain"
import { GetEmbedKeys, GetPresentations } from "#queries"
import { EmbedKeyId } from "@workshop/domain"
import { Schema } from "effect"
import { type Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

export const EmbedKeysPageModel = Schema.Struct({
  /** The plain secret of the key just created. It is shown once and gone after leaving the page. */
  maybeNewSecret: Schema.Option(Schema.String),
  /** Why the last action failed, shown until the next one starts. */
  maybeFailure: Schema.Option(ActionFailure),
  /** The time the clock last ticked, to tell active keys from expired ones. None until the first tick. */
  maybeNow: Schema.Option(Schema.Int)
})
export type EmbedKeysPageModel = typeof EmbedKeysPageModel.Type

export const EmbedKeysPageMessage = UiSchema.TaggedEnum({
  ClickedCreate: {},
  ClickedRevoke: { embedKeyId: EmbedKeyId },
  ClickedToggleTheme: {},
  TickedClock: { now: Schema.Int },
  SucceededCreateEmbedKey: { secret: Schema.String },
  FailedCreateEmbedKey: { failure: ActionFailure },
  FailedRevokeEmbedKey: { failure: ActionFailure }
})
export type EmbedKeysPageMessage = typeof EmbedKeysPageMessage.Type

export const EmbedKeysPageDef = Html.component({
  name: "EmbedKeysPage",
  model: EmbedKeysPageModel,
  message: EmbedKeysPageMessage,
  queries: {
    embedKeys: { query: GetEmbedKeys, args: () => ({}) },
    presentations: { query: GetPresentations, args: () => ({}) }
  }
})

/** `$` in the page's update handlers, for the update helpers they compose. */
export type EmbedKeysPageUpdate = Component.Update<
  EmbedKeysPageModel,
  EmbedKeysPageMessage,
  never,
  {},
  {
    readonly embedKeys: Component.QueryOne<typeof GetEmbedKeys>
    readonly presentations: Component.QueryOne<typeof GetPresentations>
  }
>
