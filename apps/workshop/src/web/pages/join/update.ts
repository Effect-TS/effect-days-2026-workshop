import { AppRoute } from "#routes"
import { Option } from "effect"
import { Command, Router } from "effect/ui"
import { respond } from "./commands.ts"
import {
  JoinAttempt,
  ParticipantPageDef,
  type ParticipantPageUpdate
} from "./definition.ts"

const startedAnswer = ($: ParticipantPageUpdate) =>
  $.evolve({ maybeEditing: Option.none(), maybeFailure: Option.none() })

export const update = ParticipantPageDef.update({
  // Leaving the code behind makes a later reload reuse the cookie.
  SucceededJoinWithCode: ($) =>
    $.evolve({ join: JoinAttempt.Settled() }).run(
      Router.replace(AppRoute, AppRoute.Poll()).pipe(Command.asNoop)
    ),

  FailedJoinWithCode: ($) => $.evolve({ join: JoinAttempt.Refused() }),

  ToggledOption: ($, { optionId, pollId }) =>
    startedAnswer($).run(respond({ pollId, response: { optionId } })),

  UpdatedEntry: ($, { pollId, text }) =>
    $.evolve({
      maybeEntryDraft: Option.some({ pollId, text }),
      maybeFailure: Option.none()
    }),

  SubmittedEntryForm: ($, { pollId, text }) =>
    startedAnswer($).run(respond({ pollId, response: { text } })),

  ClickedChangeAnswer: ($, { pollId }) =>
    $.evolve({
      maybeEditing: Option.some(pollId),
      maybeFailure: Option.none()
    }),

  SucceededRespond: ($, { pollId }) =>
    $.evolve({
      maybeEntryDraft: Option.filter((draft) => draft.pollId !== pollId)
    }),

  FailedRespond: ($, { failure, pollId }) =>
    $.evolve({
      maybeEditing: Option.some(pollId),
      maybeFailure: Option.some(failure)
    }),

  TickedClock: ($, { now }) => $.evolve({ maybeNow: Option.some(now) })
})
