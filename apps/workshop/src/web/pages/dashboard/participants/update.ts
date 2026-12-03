import { ToggleTheme } from "#commands"
import { Option } from "effect"
import { Command } from "effect/ui"
import { RemoveParticipant } from "./commands.ts"
import {
  ParticipantsPageDef,
  type ParticipantsPageUpdate
} from "./definition.ts"

/** The removal is settled or called off, so its dialog closes. */
const closedRemoveDialog = ($: ParticipantsPageUpdate) =>
  $.evolve({ maybeConfirming: Option.none() })

export const update = ParticipantsPageDef.update({
  ClickedRemove: ($, { participantId, responseCount }) =>
    $.evolve({
      maybeFailure: Option.none(),
      maybeConfirming: Option.some({ participantId, responseCount })
    }),

  SubmittedRemoveForm: ($) =>
    Option.match($.model.maybeConfirming, {
      onNone: () => $.model,
      onSome: ({ participantId }) =>
        $.evolve({ maybeFailure: Option.none() }).run(
          RemoveParticipant.make({ participantId })
        )
    }),

  RequestedCloseRemoveDialog: closedRemoveDialog,

  ClickedDismissError: ($) => $.evolve({ maybeFailure: Option.none() }),

  ClickedToggleTheme: ($) => $.run(ToggleTheme.make({}).pipe(Command.asNoop)),

  TickedClock: ($, { now }) => $.evolve({ maybeNow: Option.some(now) }),

  SucceededRemoveParticipant: closedRemoveDialog,

  FailedRemoveParticipant: ($, { failure }) =>
    closedRemoveDialog($).evolve({ maybeFailure: Option.some(failure) })
})
