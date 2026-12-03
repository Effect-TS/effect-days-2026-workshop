import { Option } from "effect"
import { ParticipantPageDef } from "./definition.ts"

export const init = ParticipantPageDef.init(() => ({
  maybeEntryDraft: Option.none(),
  maybeEditing: Option.none(),
  maybeError: Option.none()
}))
