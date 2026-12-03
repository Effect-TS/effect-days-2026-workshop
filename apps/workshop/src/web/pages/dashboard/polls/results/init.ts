import { Option } from "effect"
import { ResultsPageDef } from "./definition.ts"

export const init = ResultsPageDef.init(() => ({
  maybeFailure: Option.none()
}))
