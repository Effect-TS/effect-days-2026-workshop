import { ToggleTheme } from "#commands"
import type { ActionFailure } from "#domain"
import { Option } from "effect"
import { Command, Component } from "effect/ui"
import { CreateEmbedKey, RevokeEmbedKey } from "./commands.ts"
import {
  EmbedKeysPageDef,
  EmbedKeysPageMessage,
  type EmbedKeysPageUpdate
} from "./definition.ts"

/** An action starts: the last one's failure no longer applies. */
const startedAction = ($: EmbedKeysPageUpdate) =>
  $.evolve({ maybeFailure: Option.none() })

/** An action failed: say why until the next one starts. */
const failedAction = ($: EmbedKeysPageUpdate, failure: ActionFailure) =>
  $.evolve({ maybeFailure: Option.some(failure) })

export const update = EmbedKeysPageDef.update({
  ClickedCreate: ($) =>
    startedAction($).evolve({ maybeNewSecret: Option.none() }).run(
      CreateEmbedKey.make({})
    ),

  ClickedRevoke: ($, { embedKeyId }) =>
    startedAction($).run(
      RevokeEmbedKey.make({ embedKeyId }).pipe(
        Command.match({
          onSuccess: () => Component.noop,
          onFailure: (failure) =>
            EmbedKeysPageMessage.FailedRevokeEmbedKey({ failure })
        })
      )
    ),

  ClickedToggleTheme: ($) => $.run(ToggleTheme.make({}).pipe(Command.asNoop)),

  TickedClock: ($, { now }) => $.evolve({ maybeNow: Option.some(now) }),

  SucceededCreateEmbedKey: ($, { secret }) =>
    $.evolve({ maybeNewSecret: Option.some(secret) }),

  FailedCreateEmbedKey: ($, { failure }) => failedAction($, failure),

  FailedRevokeEmbedKey: ($, { failure }) => failedAction($, failure)
})
