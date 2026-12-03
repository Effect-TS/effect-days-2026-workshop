import type { ActionFailure } from "#domain"
import { Command, Component } from "effect/ui"
import { ResultsPageMessage } from "./definition.ts"

export const reportFailure = Command.match({
  onSuccess: () => Component.noop,
  onFailure: (failure: ActionFailure) =>
    ResultsPageMessage.FailedPollAction({ failure })
})
