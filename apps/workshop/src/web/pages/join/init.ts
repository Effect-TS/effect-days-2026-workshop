import { Option } from "effect"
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
  maybeFailure: Option.none()
})

export const init = ParticipantPageDef.init(($) =>
  Option.match(Option.fromUndefinedOr($.props.route.search.code), {
    onNone: () => modelWith(JoinAttempt.Settled()),
    onSome: (joinCode) =>
      $.set(modelWith(JoinAttempt.Joining())).run(
        JoinWithCode.make({ joinCode })
      )
  })
)
