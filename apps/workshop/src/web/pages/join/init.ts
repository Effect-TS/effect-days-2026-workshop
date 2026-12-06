import { AppRoute } from "#routes"
import { Option } from "effect"
import { Command, Router } from "effect/ui"
import { JoinWithCode } from "./commands.ts"
import {
  JoinAttempt,
  ParticipantPageDef,
  type ParticipantPageModel
} from "./definition.ts"

const modelWith = (join: JoinAttempt): ParticipantPageModel => ({
  join,
  maybeEntryDraft: Option.none(),
  maybeEditing: Option.none(),
  maybeFailure: Option.none(),
  maybeNow: Option.none()
})

// /join without a code has nothing to join with, so it moves on to /poll,
// where the cookie decides.
export const init = ParticipantPageDef.init(($) => {
  const { route } = $.props
  if (route._tag === "Poll") {
    return modelWith(JoinAttempt.Settled())
  }

  return Option.match(Option.fromUndefinedOr(route.search.code), {
    onNone: () =>
      $.set(modelWith(JoinAttempt.Settled())).run(
        Router.replace(AppRoute, AppRoute.Poll()).pipe(Command.asNoop)
      ),
    onSome: (joinCode) =>
      $.set(modelWith(JoinAttempt.Joining())).run(
        JoinWithCode.make({ joinCode })
      )
  })
})
