import { Option } from "effect"
import { EmbedKeysPageDef } from "./definition.ts"

export const init = EmbedKeysPageDef.init(() => ({
  maybeNewSecret: Option.none(),
  maybeFailure: Option.none(),
  maybeNow: Option.none()
}))
