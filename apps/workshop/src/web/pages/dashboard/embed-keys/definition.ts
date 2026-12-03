import { ActionFailure } from "#domain"
import { GetEmbedKeys, GetPresentations } from "#queries"
import { EmbedKeyId } from "@workshop/domain"
import { Schema } from "effect"
import { type Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

export const EmbedKeysPageModel = Schema.Struct({
  maybeNewSecret: Schema.Option(Schema.String),
  maybeFailure: Schema.Option(ActionFailure),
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
