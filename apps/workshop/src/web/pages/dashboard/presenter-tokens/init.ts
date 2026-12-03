import { Option } from "effect"
import { PresenterTokensPageDef } from "./definition.ts"

export const init = PresenterTokensPageDef.init(() => ({
  maybeNewSecret: Option.none(),
  maybeFailure: Option.none(),
  maybeNow: Option.none()
}))
