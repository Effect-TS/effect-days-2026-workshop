import { Component } from "effect/ui"
import { ClosePoll, HideEntry, RevealResults, StepPoll } from "../Commands.ts"
import * as LiveStream from "../LiveStream.ts"
import { GetPresentations, GetPresenter } from "../Queries.ts"
import { PresenterPageDef } from "./definition.ts"
import { init } from "./init.ts"
import { subscriptions } from "./subscriptions.ts"
import { update } from "./update.ts"
import { view } from "./view.ts"

/**
 * The full-screen Presenter View of one Presentation, to project in the room.
 * It starts on the join screen (join URL and QR code). The right and left
 * arrows (or a clicker's Page Down and Page Up) activate the next or previous
 * Poll and show its results live; `J` closes the Active Poll and goes back to
 * the join screen; `R` reveals Hidden Results; `F` enters full screen.
 * Clicking a Word Cloud entry's × hides it.
 */
export const PresenterPage = PresenterPageDef.make({ init, update, subscriptions, view }).pipe(
  Component.provide([
    GetPresenter.layer,
    GetPresentations.layer,
    StepPoll.layer,
    ClosePoll.layer,
    HideEntry.layer,
    RevealResults.layer,
    LiveStream.LiveStreamLayer
  ])
)
