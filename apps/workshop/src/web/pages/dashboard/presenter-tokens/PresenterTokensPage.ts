import { ToggleTheme } from "#commands"
import { GetPresentations, GetPresenterTokens } from "#queries"
import { ApiClient } from "#services"
import { Layer } from "effect"
import { Component } from "effect/ui"
import { CreatePresenterToken, RevokePresenterToken } from "./commands.ts"
import { PresenterTokensPageDef } from "./definition.ts"
import { init } from "./init.ts"
import { subscriptions } from "./subscriptions.ts"
import { update } from "./update.ts"
import { view } from "./view.ts"

export const PresenterTokensPageNoDeps = PresenterTokensPageDef.make({
  init,
  update,
  subscriptions,
  view
})

export const PresenterTokensPage = PresenterTokensPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      GetPresenterTokens.layer,
      GetPresentations.layer,
      CreatePresenterToken.layer,
      RevokePresenterToken.layer,
      ToggleTheme.layer
    ).pipe(Layer.provide(ApiClient.layer))
  )
)
