import {
  icon,
  matchLoadable,
  refreshFailure,
  resultsView,
  staleText
} from "#components"
import { actionFailureText, encodeQrMatrix } from "#domain"
import { AppRoute } from "#routes"
import { JOIN_PATH, joinUrl, type ResultsSnapshot } from "@workshop/domain"
import { Array, Option } from "effect"
import { Button } from "effect/ui/kit"
import {
  PresenterPageDef,
  PresenterPageMessage,
  type PresenterPageModel
} from "./definition.ts"

const joinScreen = PresenterPageDef.fragment((h, joinCode: string) => {
  const url = joinUrl(location.origin, joinCode)
  const qr = encodeQrMatrix(url)
  // Shown without the scheme, split so the host, path and Join Code read apart.
  const host = new URL(url).host
  const path = `${JOIN_PATH}?code=`
  const code = url.slice(url.indexOf(path) + path.length)

  return h.div
    .class("presenter-join")
    .children(
      h.h1
        .class("presenter-join-lead")
        .children("Scan to join"),
      h.svg
        .class("presenter-qr")
        .attrs({
          viewBox: `0 0 ${qr.size} ${qr.size}`,
          role: "img",
          "aria-label": `QR code for ${url}`,
          "shape-rendering": "crispEdges"
        })
        .children(
          h.rect.attrs({
            width: String(qr.size),
            height: String(qr.size),
            rx: "1.5",
            fill: "#ffffff"
          }),
          h.path.attrs({
            d: Array.map(qr.cells, ({ x, y }) => `M${x} ${y}h1v1h-1z`).join(""),
            fill: "#000000"
          })
        ),
      h.p
        .class("presenter-join-url")
        .style({
          "--url-chars": String(host.length + path.length + code.length)
        })
        .children(
          h.span
            .class("presenter-join-host")
            .children(host),
          h.span
            .class("presenter-join-path")
            .children(path),
          h.span
            .class("presenter-join-code")
            .children(code)
        )
    )
})

const pollScreen = PresenterPageDef.fragment((h, poll: ResultsSnapshot) =>
  h.div
    .class("presenter-poll")
    .children(
      h.h1
        .class("presenter-question")
        .children(poll.question),
      resultsView(h, poll, {
        onHide: (text) =>
          PresenterPageMessage.ClickedHide({ pollId: poll.pollId, text })
      })
    )
)

const footerNotice = PresenterPageDef.fragment((h, model: PresenterPageModel) =>
  Option.match(model.maybeFailure, {
    onSome: (failure) =>
      h.span
        .class("presenter-error")
        .children(actionFailureText(failure)),
    onNone: () =>
      Option.match(refreshFailure(h.queries.presenter), {
        onNone: () => null,
        onSome: (message) =>
          h.span
            .class("presenter-error")
            .attr("role", "status")
            .children(staleText(message))
      })
  })
)

export const view = PresenterPageDef.view((h, model) => {
  const body = matchLoadable(h.queries.presenter, {
    onLoading: () =>
      h.p
        .class("presenter-message")
        .children("Loading..."),
    onFailure: (message) =>
      h.p
        .class("presenter-message")
        .attr("role", "alert")
        .children(message),
    onValue: Option.match({
      onNone: () =>
        h.p
          .class("presenter-message")
          .children("That Presentation doesn't exist."),
      onSome: (snapshot) =>
        Option.match(Option.fromNullishOr(snapshot.activePoll), {
          onNone: () => joinScreen(h, snapshot.joinCode),
          onSome: (poll) => pollScreen(h, poll)
        })
    })
  })

  return h.main
    .class("presenter")
    .children(
      body,
      h.footer
        .class("presenter-footer")
        .children(
          footerNotice(h, model),
          h.span.children(
            "← → Poll · J join screen · R reveal results · F full screen · T theme"
          ),
          Button(h, { onPress: PresenterPageMessage.PressedToggleTheme() })
            .class("presenter-theme")
            .attr("title", "Switch light or dark (T)")
            .attr("aria-label", "Switch light or dark")
            .children(
              icon(h, "moon").class("dark:hidden"),
              icon(h, "sun").class("hidden dark:block")
            ),
          h.a
            .attr("href", AppRoute.Dashboard.href())
            .children("Dashboard")
        )
    )
})
