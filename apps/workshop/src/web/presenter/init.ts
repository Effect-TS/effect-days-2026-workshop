import { Option } from "effect"
import { PresenterPageDef } from "./definition.ts"

export const init = PresenterPageDef.init(() => ({
  maybeLive: Option.none(),
  maybeLastShown: Option.none(),
  maybeError: Option.none()
}))
