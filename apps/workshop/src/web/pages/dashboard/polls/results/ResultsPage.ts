import { ActivatePoll, ClosePoll, HideEntry, RevealResults } from "#commands"
import { LiveResults } from "#queries"
import { ApiClient, LiveStream } from "#services"
import { Layer } from "effect"
import { Component } from "effect/ui"
import { ResultsPageDef } from "./definition.ts"
import { init } from "./init.ts"
import { update } from "./update.ts"
import { view } from "./view.ts"

/**
 * The Dashboard's results page for one Poll, updating live: counts per option
 * or the Word Cloud (where the Facilitator can hide an entry), and the total.
 * While results are hidden it shows only the total and a Reveal button.
 */
export const ResultsPageNoDeps = ResultsPageDef.make({ init, update, view })

export const ResultsPage = ResultsPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      LiveResults.layer,
      ActivatePoll.layer,
      ClosePoll.layer,
      HideEntry.layer,
      RevealResults.layer
    ).pipe(Layer.provide(LiveStream.layer), Layer.provide(ApiClient.layer))
  )
)
