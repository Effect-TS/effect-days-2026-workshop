import { ActivatePoll, ClosePoll, HideEntry, RevealResults } from "#commands"
import { Option } from "effect"
import { reportFailure } from "./commands.ts"
import { ResultsPageDef, type ResultsPageUpdate } from "./definition.ts"

/** A Poll action starts: the last one's failure no longer applies. */
const startedAction = ($: ResultsPageUpdate) =>
  $.evolve({ maybeFailure: Option.none() })

export const update = ResultsPageDef.update({
  ClickedActivate: ($) =>
    startedAction($).run(
      ActivatePoll.make({ pollId: $.props.pollId }).pipe(reportFailure)
    ),

  ClickedClose: ($) =>
    startedAction($).run(
      ClosePoll.make({ pollId: $.props.pollId }).pipe(reportFailure)
    ),

  ClickedHide: ($, { text }) =>
    startedAction($).run(
      HideEntry.make({ pollId: $.props.pollId, text }).pipe(reportFailure)
    ),

  ClickedReveal: ($) =>
    startedAction($).run(
      RevealResults.make({ pollId: $.props.pollId }).pipe(reportFailure)
    ),

  FailedPollAction: ($, { failure }) =>
    $.evolve({ maybeFailure: Option.some(failure) })
})
