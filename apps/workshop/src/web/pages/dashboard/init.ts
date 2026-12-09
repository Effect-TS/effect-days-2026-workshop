import { DEFAULT_TIMER_SECONDS } from "#domain"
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
  maybeFailure: Option.none(),
  timerSeconds: DEFAULT_TIMER_SECONDS,
  maybeNow: Option.none()
})

// Dropping `?new` from the URL keeps a reload from reopening the dialog.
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
