import { ToggleTheme } from "#commands"
import type { ActionFailure } from "#domain"
import { Option } from "effect"
import { Command, Component } from "effect/ui"
import { CreatePresenterToken, RevokePresenterToken } from "./commands.ts"
import {
  PresenterTokensPageDef,
  PresenterTokensPageMessage,
  type PresenterTokensPageUpdate
} from "./definition.ts"

const startedAction = ($: PresenterTokensPageUpdate) =>
  $.evolve({ maybeFailure: Option.none() })

const failedAction = ($: PresenterTokensPageUpdate, failure: ActionFailure) =>
  $.evolve({ maybeFailure: Option.some(failure) })

export const update = PresenterTokensPageDef.update({
  ClickedCreate: ($) =>
    startedAction($)
      .evolve({ maybeNewSecret: Option.none() })
      .run(CreatePresenterToken.make({})),

  ClickedRevoke: ($, { presenterTokenId }) =>
    startedAction($).run(
      RevokePresenterToken.make({ presenterTokenId }).pipe(
        Command.match({
          onSuccess: () => Component.noop,
          onFailure: (failure) =>
            PresenterTokensPageMessage.FailedRevokePresenterToken({ failure })
        })
      )
    ),

  ClickedToggleTheme: ($) => $.run(ToggleTheme.make({}).pipe(Command.asNoop)),

  TickedClock: ($, { now }) => $.evolve({ maybeNow: Option.some(now) }),

  SucceededCreatePresenterToken: ($, { secret }) =>
    $.evolve({ maybeNewSecret: Option.some(secret) }),

  FailedCreatePresenterToken: ($, { failure }) => failedAction($, failure),

  FailedRevokePresenterToken: ($, { failure }) => failedAction($, failure)
})
