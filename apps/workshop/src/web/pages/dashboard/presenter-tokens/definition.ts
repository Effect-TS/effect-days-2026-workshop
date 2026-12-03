import { ActionFailure } from "#domain"
import { GetPresentations, GetPresenterTokens } from "#queries"
import { PresenterTokenId } from "@workshop/domain"
import { Schema } from "effect"
import { type Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

export const PresenterTokensPageModel = Schema.Struct({
  maybeNewSecret: Schema.Option(Schema.String),
  maybeFailure: Schema.Option(ActionFailure),
  maybeNow: Schema.Option(Schema.Int)
})
export type PresenterTokensPageModel = typeof PresenterTokensPageModel.Type

export const PresenterTokensPageMessage = UiSchema.TaggedEnum({
  ClickedCreate: {},
  ClickedRevoke: { presenterTokenId: PresenterTokenId },
  ClickedToggleTheme: {},
  TickedClock: { now: Schema.Int },
  SucceededCreatePresenterToken: { secret: Schema.String },
  FailedCreatePresenterToken: { failure: ActionFailure },
  FailedRevokePresenterToken: { failure: ActionFailure }
})
export type PresenterTokensPageMessage = typeof PresenterTokensPageMessage.Type

export const PresenterTokensPageDef = Html.component({
  name: "PresenterTokensPage",
  model: PresenterTokensPageModel,
  message: PresenterTokensPageMessage,
  queries: {
    presenterTokens: { query: GetPresenterTokens, args: () => ({}) },
    presentations: { query: GetPresentations, args: () => ({}) }
  }
})

export type PresenterTokensPageUpdate = Component.Update<
  PresenterTokensPageModel,
  PresenterTokensPageMessage,
  never,
  {},
  {
    readonly presenterTokens: Component.QueryOne<typeof GetPresenterTokens>
    readonly presentations: Component.QueryOne<typeof GetPresentations>
  }
>
