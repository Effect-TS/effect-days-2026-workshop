import { Option } from "effect"
import { Removal, ParticipantsPageDef } from "./definition.ts"

export const init = ParticipantsPageDef.init(() => ({
  removal: Removal.Idle(),
  busy: false,
  maybeNow: Option.none()
}))
