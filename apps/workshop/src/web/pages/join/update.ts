import { AppRoute } from "#routes"
import { Option } from "effect"
import { Command, Router } from "effect/ui"
import { respond } from "./commands.ts"
import {
  JoinAttempt,
  ParticipantPageDef,
  type ParticipantPageUpdate
} from "./definition.ts"

/** An answer is on its way: the form closes, and the last answer's failure no longer applies. */
const startedAnswer = ($: ParticipantPageUpdate) =>
  $.evolve({ maybeEditing: Option.none(), maybeFailure: Option.none() })

export const update = ParticipantPageDef.update({
  // Drops the code from the address bar, so reloading later reuses the cookie.
  SucceededJoinWithCode: ($) =>
    $.evolve({ join: JoinAttempt.Settled() }).run(
      Router.patchSearch(AppRoute, $.props.route, { code: undefined }).pipe(
        Command.asNoop
      )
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

  // Back to the form, where the answer the server kept shows.
  FailedRespond: ($, { failure, pollId }) =>
    $.evolve({
      maybeEditing: Option.some(pollId),
      maybeFailure: Option.some(failure)
    })
})
