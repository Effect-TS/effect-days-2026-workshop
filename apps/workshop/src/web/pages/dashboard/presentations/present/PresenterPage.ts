import { ClosePoll, HideEntry, RevealResults, ToggleTheme } from "#commands"
import { GetPresentations, LivePresenter } from "#queries"
import { ApiClient, LiveStream } from "#services"
import { Layer } from "effect"
import { Component } from "effect/ui"
import { StepPoll } from "./commands.ts"
import { PresenterPageDef } from "./definition.ts"
import { init } from "./init.ts"
import { subscriptions } from "./subscriptions.ts"
import { update } from "./update.ts"
import { view } from "./view.ts"

export const PresenterPageNoDeps = PresenterPageDef.make({
  init,
  update,
  subscriptions,
  view
})

export const PresenterPage = PresenterPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      LivePresenter.layer,
      GetPresentations.layer,
      StepPoll.layer,
      ClosePoll.layer,
      HideEntry.layer,
      RevealResults.layer,
      ToggleTheme.layer
    ).pipe(Layer.provide(LiveStream.layer), Layer.provide(ApiClient.layer))
  )
)
