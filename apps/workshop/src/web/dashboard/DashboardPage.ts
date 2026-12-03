import { Component } from "effect/ui"
import {
  ActivatePoll,
  AddMultipleChoicePoll,
  AddWordCloudPoll,
  ChangeJoinCode,
  ClearResponses,
  ClosePoll,
  CreatePresentation,
  DeletePoll,
  DeletePresentation,
  EditPoll,
  RenamePresentation,
  ReorderPolls,
  RevealResults,
  SetHiddenResults
} from "../Commands.ts"
import { LiveStreamLayer } from "../LiveStream.ts"
import { GetPresentations, GetPresenter } from "../Queries.ts"
import { ToggleTheme } from "../Theme.ts"
import { DashboardPageDef } from "./definition.ts"
import { init } from "./init.ts"
import { subscriptions } from "./subscriptions.ts"
import { update } from "./update.ts"
import { view } from "./view.ts"

export const DashboardPage = DashboardPageDef.make({ init, update, subscriptions, view }).pipe(
  Component.provide([
    GetPresentations.layer,
    GetPresenter.layer,
    CreatePresentation.layer,
    RenamePresentation.layer,
    DeletePresentation.layer,
    AddMultipleChoicePoll.layer,
    AddWordCloudPoll.layer,
    EditPoll.layer,
    DeletePoll.layer,
    ReorderPolls.layer,
    ClearResponses.layer,
    ActivatePoll.layer,
    ClosePoll.layer,
    ChangeJoinCode.layer,
    SetHiddenResults.layer,
    RevealResults.layer,
    ToggleTheme.layer,
    LiveStreamLayer
  ])
)
