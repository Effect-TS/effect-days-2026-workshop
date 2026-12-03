import { Command } from "effect/ui"
import { Option } from "effect"
import { CreateEmbedKey, RevokeEmbedKey } from "../Commands.ts"
import { ToggleTheme } from "../Theme.ts"
import { EmbedKeysPageDef, Message } from "./definition.ts"
import type { UpdateOf } from "../ui/UpdateOf.ts"

const handlers = EmbedKeysPageDef.update({
  ClickedCreate: ($) =>
    $.evolve({ busy: true, maybeError: Option.none(), maybeNewSecret: Option.none() }).run(
      Command.map(CreateEmbedKey.make({}), (result) => Message.CompletedCreate({ result }))
    ),

  ClickedRevoke: ($, { embedKeyId }) =>
    $.evolve({ busy: true, maybeError: Option.none() }).run(
      Command.map(RevokeEmbedKey.make({ embedKeyId }), (result) => Message.CompletedRevoke({ result }))
    ),

  ClickedToggleTheme: ($) =>
    $.run(Command.map(ToggleTheme.make({}), (theme) => Message.CompletedToggleTheme({ theme }))),

  CompletedToggleTheme: ($) => $.model,

  CompletedCreate: ($, { result }) =>
    result.ok
      ? $.evolve({ busy: false, maybeNewSecret: Option.some(result.secret) })
      : $.evolve({ busy: false, maybeError: Option.some(result.error) }),

  CompletedRevoke: ($, { result }) =>
    $.evolve({ busy: false, maybeError: result.ok ? Option.none() : Option.some(result.error) }),

  TickedClock: ($, { now }) => $.evolve({ maybeNow: Option.some(now) })
})

/** One handler per message, behind a named `$` type so the export's type can be written out. */
export function update($: UpdateOf<typeof EmbedKeysPageDef>, message: typeof Message.Type) {
  return handlers($, message)
}
