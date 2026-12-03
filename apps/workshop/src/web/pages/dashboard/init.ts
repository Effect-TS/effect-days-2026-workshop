import { AppRoute } from "#routes"
import { Option } from "effect"
import { Command, Router } from "effect/ui"
import {
  DashboardDialog,
  DashboardPageDef,
  type DashboardPageModel
} from "./definition.ts"

const modelWith = (
  maybeDialog: Option.Option<DashboardDialog>
): DashboardPageModel => ({
  maybeSelectedPollId: Option.none(),
  filter: "all",
  maybeRenaming: Option.none(),
  maybeDialog,
  maybeFailure: Option.none()
})

// `?new` opens the New Presentation dialog once: dropped from the URL, a reload doesn't reopen it.
export const init = DashboardPageDef.init(($) =>
  $.props.route.search.new === true
    ? $.set(
      modelWith(Option.some(DashboardDialog.NewPresentation({ title: "" })))
    ).run(
      Router.patchSearch(AppRoute, $.props.route, { new: undefined }).pipe(
        Command.asNoop
      )
    )
    : modelWith(Option.none())
)
