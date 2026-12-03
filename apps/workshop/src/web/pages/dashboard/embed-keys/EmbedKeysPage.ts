import { ToggleTheme } from "#commands"
import { GetEmbedKeys, GetPresentations } from "#queries"
import { ApiClient } from "#services"
import { Layer } from "effect"
import { Component } from "effect/ui"
import { CreateEmbedKey, RevokeEmbedKey } from "./commands.ts"
import { EmbedKeysPageDef } from "./definition.ts"
import { init } from "./init.ts"
import { subscriptions } from "./subscriptions.ts"
import { update } from "./update.ts"
import { view } from "./view.ts"

export const EmbedKeysPageNoDeps = EmbedKeysPageDef.make({
  init,
  update,
  subscriptions,
  view
})

export const EmbedKeysPage = EmbedKeysPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      GetEmbedKeys.layer,
      GetPresentations.layer,
      CreateEmbedKey.layer,
      RevokeEmbedKey.layer,
      ToggleTheme.layer
    ).pipe(Layer.provide(ApiClient.layer))
  )
)
