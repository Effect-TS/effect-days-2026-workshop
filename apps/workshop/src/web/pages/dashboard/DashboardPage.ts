import { ActivatePoll, ClosePoll, RevealResults, ToggleTheme } from "#commands"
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
import { update } from "./update.ts"
import { view } from "./view.ts"

/**
 * The Facilitators' Dashboard: every Presentation in the sidebar, the
 * showing one's numbers and Polls in the middle, and the selected Poll's
 * live results and controls on the right.
 */
export const DashboardPageNoDeps = DashboardPageDef.make({ init, update, view })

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
      RevealResults.layer,
      ToggleTheme.layer
    ).pipe(Layer.provide(LiveStream.layer), Layer.provide(ApiClient.layer))
  )
)
