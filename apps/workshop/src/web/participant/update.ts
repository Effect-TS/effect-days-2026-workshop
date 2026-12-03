import { Command } from "effect/ui"
import type { PollId, ResponseInput } from "@workshop/domain"
import { Option } from "effect"
import { Respond } from "../Commands.ts"
import { respondFailureText } from "../InvalidInputText.ts"
import { Message, ParticipantPageDef } from "./definition.ts"
import type { UpdateOf } from "../ui/UpdateOf.ts"

/** Sends the Participant's Response to `pollId`, reporting whether the server kept it. */
const respond = (pollId: PollId, response: ResponseInput) =>
  Respond.make({ pollId, response }).pipe(
    Command.match({
      onSuccess: () => Message.SucceededRespond({ pollId }),
      onFailure: (error) => Message.FailedRespond({ pollId, error: respondFailureText(error) })
    })
  )

const handlers = ParticipantPageDef.update({
  ChoseOption: ($, { pollId, optionId }) =>
    $.evolve({ maybeEditing: Option.none(), maybeError: Option.none() }).run(respond(pollId, { optionId })),

  ChangedEntry: ($, { pollId, text }) =>
    $.evolve({ maybeEntryDraft: Option.some({ pollId, text }), maybeError: Option.none() }),

  SubmittedEntry: ($, { pollId, text }) =>
    $.evolve({ maybeEditing: Option.none(), maybeError: Option.none() }).run(respond(pollId, { text })),

  ClickedChangeAnswer: ($, { pollId }) => $.evolve({ maybeEditing: Option.some(pollId), maybeError: Option.none() }),

  SucceededRespond: ($, { pollId }) =>
    Option.exists($.model.maybeEntryDraft, (draft) => draft.pollId === pollId)
      ? $.evolve({ maybeEntryDraft: Option.none() })
      : $.model,

  // Back to the form, where the answer the server kept shows.
  FailedRespond: ($, { pollId, error }) =>
    $.evolve({ maybeEditing: Option.some(pollId), maybeError: Option.some(error) })
})

/** One handler per message, behind a named `$` type so the export's type can be written out. */
export function update($: UpdateOf<typeof ParticipantPageDef>, message: typeof Message.Type) {
  return handlers($, message)
}
