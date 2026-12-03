import { Command } from "effect/ui"
import { Option } from "effect"
import { RemoveParticipant } from "../Commands.ts"
import { ToggleTheme } from "../Theme.ts"
import { Message, ParticipantsPageDef, Removal } from "./definition.ts"
import type { UpdateOf } from "../ui/UpdateOf.ts"

const handlers = ParticipantsPageDef.update({
  ClickedRemove: ($, { participantId, responseCount }) =>
    $.evolve({ removal: Removal.Confirming({ participantId, responseCount }) }),

  ConfirmedRemove: ($) =>
    Removal.match($.model.removal, {
      Idle: () => $.model,

      Failed: () => $.model,

      Confirming: ({ participantId }) =>
        $.evolve({ busy: true }).run(
          Command.map(RemoveParticipant.make({ participantId }), (result) => Message.CompletedRemove({ result }))
        )
    }),

  ClickedCancel: ($) => $.evolve({ removal: Removal.Idle() }),

  ClickedDismissError: ($) => $.evolve({ removal: Removal.Idle() }),

  ClickedToggleTheme: ($) =>
    $.run(Command.map(ToggleTheme.make({}), (theme) => Message.CompletedToggleTheme({ theme }))),

  CompletedToggleTheme: ($) => $.model,

  CompletedRemove: ($, { result }) =>
    $.evolve({ busy: false, removal: result.ok ? Removal.Idle() : Removal.Failed({ error: result.error }) }),

  TickedClock: ($, { now }) => $.evolve({ maybeNow: Option.some(now) })
})

/** One handler per message, behind a named `$` type so the export's type can be written out. */
export function update($: UpdateOf<typeof ParticipantsPageDef>, message: typeof Message.Type) {
  return handlers($, message)
}
