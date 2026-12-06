import {
  ActivatePoll,
  ClosePoll,
  RevealResults,
  StartTimedPoll,
  ToggleTheme
} from "#commands"
import { GetPresentations, LivePresenter, LiveResults } from "#queries"
import { ApiClient, LiveStream } from "#services"
import { Layer } from "effect"
import { Component } from "effect/ui"
import {
  AddMultipleChoicePoll,
  AddWordCloudPoll,
  ChangeJoinCode,
  ClearResponses,
  CreatePresentation,
  DeletePoll,
  DeletePresentation,
  EditPoll,
  RenamePresentation,
  ReorderPolls,
  SetHiddenResults
} from "./commands.ts"
import { DashboardPageDef } from "./definition.ts"
import { init } from "./init.ts"
import { subscriptions } from "./subscriptions.ts"
import { update } from "./update.ts"
import { view } from "./view.ts"

export const DashboardPageNoDeps = DashboardPageDef.make({
  init,
  update,
  subscriptions,
  view
})

export const DashboardPage = DashboardPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      GetPresentations.layer,
      LivePresenter.layer,
      LiveResults.layer,
      CreatePresentation.layer,
      RenamePresentation.layer,
      DeletePresentation.layer,
      AddMultipleChoicePoll.layer,
      AddWordCloudPoll.layer,
      EditPoll.layer,
      DeletePoll.layer,
      ReorderPolls.layer,
      ClearResponses.layer,
      ChangeJoinCode.layer,
      SetHiddenResults.layer,
      ActivatePoll.layer,
      ClosePoll.layer,
      StartTimedPoll.layer,
      RevealResults.layer,
      ToggleTheme.layer
    ).pipe(Layer.provide(LiveStream.layer), Layer.provide(ApiClient.layer))
  )
)
