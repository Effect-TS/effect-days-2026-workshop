import { Option } from "effect"
import { ParticipantsPageDef } from "./definition.ts"

export const init = ParticipantsPageDef.init(() => ({
  maybeConfirming: Option.none(),
  maybeFailure: Option.none(),
  maybeNow: Option.none()
}))
