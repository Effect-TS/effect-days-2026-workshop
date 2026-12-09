import { LiveParticipant, LiveResults } from "#queries"
import {
  ApiClient,
  LiveStream,
  ParticipantWrites,
  ResultsWrites
} from "#services"
import { Layer } from "effect"
import { Component } from "effect/ui"
import { JoinWithCode, Respond } from "./commands.ts"
import { ParticipantPageDef } from "./definition.ts"
import { init } from "./init.ts"
import { subscriptions } from "./subscriptions.ts"
import { update } from "./update.ts"
import { view } from "./view.ts"

export const ParticipantPageNoDeps = ParticipantPageDef.make({
  init,
  update,
  subscriptions,
  view
})

export const ParticipantPage = ParticipantPageNoDeps.pipe(
  Component.provide(
    // `Respond` and the queries must share one `ParticipantWrites` and one
    // `ResultsWrites`.
    Layer.mergeAll(
      LiveParticipant.layer,
      LiveResults.layerWithWrites,
      Respond.layer,
      JoinWithCode.layer
    ).pipe(
      Layer.provide([
        ParticipantWrites.layer,
        ResultsWrites.layer,
        LiveStream.layer
      ]),
      Layer.provide(ApiClient.layer)
    )
  )
)
