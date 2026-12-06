import { Option } from "effect"
import { PresenterPageDef } from "./definition.ts"

export const init = PresenterPageDef.init(() => ({
  maybeLastShown: Option.none(),
  maybeFailure: Option.none(),
  maybeNow: Option.none()
}))
