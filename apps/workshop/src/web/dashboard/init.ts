import { Option } from "effect"
import { DashboardPageDef, Dialog, type Model } from "./definition.ts"

export const init = DashboardPageDef.init(($): Model => ({
  maybeSelectedPollId: Option.none(),
  filter: "all",
  maybeRenaming: Option.none(),
  maybeDialog: $.props.newPresentation ? Option.some(Dialog.NewPresentation({ title: "" })) : Option.none(),
  busy: false,
  maybeError: Option.none(),
  maybePresenter: Option.none(),
  maybeInspected: Option.none()
}))
