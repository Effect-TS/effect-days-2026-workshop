import { Option } from "effect"
import { EmbedKeysPageDef } from "./definition.ts"

export const init = EmbedKeysPageDef.init(() => ({
  maybeNewSecret: Option.none(),
  busy: false,
  maybeError: Option.none(),
  maybeNow: Option.none()
}))
