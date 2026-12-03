import type { ActionFailure } from "#domain"
import { Command, Component } from "effect/ui"
import { ResultsPageMessage } from "./definition.ts"

/** A Poll action reports nothing when it succeeds, and why it failed when it doesn't. */
export const reportFailure = Command.match({
  onSuccess: () => Component.noop,
  onFailure: (failure: ActionFailure) =>
    ResultsPageMessage.FailedPollAction({ failure })
})
