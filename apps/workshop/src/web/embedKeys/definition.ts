import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { EmbedKeyId } from "@workshop/domain"
import { Schema } from "effect"
import { ActionResult, CreatedEmbedKeyResult } from "../Commands.ts"
import { GetEmbedKeys, GetPresentations } from "../Queries.ts"
import { Theme } from "../Theme.ts"

export const Model = Schema.Struct({
  /** The plain secret of the key just created. It is shown once and gone after leaving the page. */
  maybeNewSecret: Schema.Option(Schema.String),
  busy: Schema.Boolean,
  maybeError: Schema.Option(Schema.String),
  /** The time the clock last ticked, to tell active keys from expired ones. None until the first tick. */
  maybeNow: Schema.Option(Schema.Int)
})
export type Model = typeof Model.Type

export const Message = UiSchema.TaggedEnum({
  ClickedCreate: {},
  ClickedRevoke: { embedKeyId: EmbedKeyId },
  ClickedToggleTheme: {},
  CompletedToggleTheme: { theme: Theme },
  CompletedCreate: { result: CreatedEmbedKeyResult },
  CompletedRevoke: { result: ActionResult },
  TickedClock: { now: Schema.Int }
})

export const EmbedKeysPageDef = Html.component({
  name: "EmbedKeysPage",
  model: Model,
  message: Message,
  queries: {
    embedKeys: { query: GetEmbedKeys, args: () => ({}) },
    presentations: { query: GetPresentations, args: () => ({}) }
  }
})
