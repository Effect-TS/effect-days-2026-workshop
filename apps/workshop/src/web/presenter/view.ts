import { DASHBOARD_PATH, joinUrl, type ResultsSnapshot } from "@workshop/domain"
import { Option } from "effect"
import { encodeQrMatrix } from "../QrCode.ts"
import { resultsView } from "../ResultsView.ts"
import * as LiveStream from "../LiveStream.ts"
import { matchLoadable, refreshFailure, staleText } from "../ui/Loadable.ts"
import { Message, type Model, PresenterPageDef } from "./definition.ts"

const presenterMessage = PresenterPageDef.fragment((h, text: string) => h.p.class("presenter-message").children(text))

const joinScreen = PresenterPageDef.fragment((h, joinCode: string) => {
  const url = joinUrl(location.origin, joinCode)
  const qr = encodeQrMatrix(url)

  return h.div.class("presenter-join").children(
    h.div
      .class("presenter-join-text")
      .children(
        h.p.class("presenter-join-lead").children("Join on your phone"),
        h.p.class("presenter-join-url").children(url)
      ),
    h.svg
      .class("presenter-qr")
      .attrs({
        viewBox: `0 0 ${qr.size} ${qr.size}`,
        role: "img",
        "aria-label": `QR code for ${url}`,
        "shape-rendering": "crispEdges"
      })
      .children(
        h.rect.attrs({ width: String(qr.size), height: String(qr.size), fill: "#ffffff" }),
        h.path.attrs({ d: qr.cells.map(({ x, y }) => `M${x} ${y}h1v1h-1z`).join(""), fill: "#000000" })
      )
  )
})

const pollScreen = PresenterPageDef.fragment((h, activePoll: ResultsSnapshot) =>
  h.div.class("presenter-poll").children(
    h.h1.class("presenter-question").children(activePoll.question),
    resultsView(h, activePoll, {
      onHide: (text) => Message.ClickedHide({ pollId: activePoll.pollId, text })
    })
  )
)

const screen = PresenterPageDef.fragment((h, model: Model) =>
  matchLoadable(h.queries.presenter, {
    onLoading: () => presenterMessage(h, "Loading..."),
    onFailure: (failure) => h.p.class("presenter-message").attr("role", "alert").children(failure),
    onValue: (maybeValue) =>
      Option.match(maybeValue, {
        onNone: () => presenterMessage(h, "That Presentation doesn't exist."),
        onSome: (value) => {
          // The newest snapshot, so a changed Join Code reaches the join screen live.
          const snapshot = LiveStream.newerOf(value, model.maybeLive)
          const activePoll = snapshot.activePoll

          return activePoll === null ? joinScreen(h, snapshot.joinCode) : pollScreen(h, activePoll)
        }
      })
  })
)

/** The footer's status: the last action's error, else a failed refetch's, else nothing. */
const footerStatus = PresenterPageDef.fragment((h, maybeError: Option.Option<string>) =>
  Option.match(maybeError, {
    onSome: (error) => h.span.class("presenter-error").children(error),
    onNone: () =>
      Option.match(refreshFailure(h.queries.presenter), {
        onNone: () => null,
        onSome: (failure) => h.span.class("presenter-error").attr("role", "status").children(staleText(failure))
      })
  })
)

export const view = PresenterPageDef.view((h, model) =>
  h.main
    .class("presenter")
    .children(
      screen(h, model),
      h.footer
        .class("presenter-footer")
        .children(
          footerStatus(h, model.maybeError),
          h.span.children("← → Poll · J join screen · R reveal results · F full screen"),
          h.a.attr("href", DASHBOARD_PATH).children("Dashboard")
        )
    )
)
