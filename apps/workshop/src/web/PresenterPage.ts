import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html, HtmlSubscription } from "effect/ui/html"
import {
  DASHBOARD_PATH,
  joinUrl,
  PollId,
  PresentationId,
  PresenterSnapshot,
  type Presentation,
  stepPoll
} from "@workshop/domain"
import { Effect, Option, Schema, Stream } from "effect"
import { AsyncResult } from "effect/reactivity"
import { ActionResult, ClosePoll, HideEntry, RevealResults, StepPoll } from "./Commands.ts"
import * as LiveStream from "./LiveStream.ts"
import { encodeQrMatrix } from "./QrCode.ts"
import { GetPresentations, GetPresenter } from "./Queries.ts"
import { resultsView } from "./ResultsView.ts"
import { matchLoadable, refreshFailure, staleText } from "./ui/Loadable.ts"

const Props = Schema.Struct({ presentationId: PresentationId })

const Model = Schema.Struct({
  /** The newest Presenter snapshot pushed over the live stream. */
  live: Schema.NullOr(PresenterSnapshot),
  /** The Poll last on screen, so the right arrow from the join screen goes on from there. */
  lastShown: Schema.NullOr(PollId),
  error: Schema.NullOr(Schema.String)
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  PressedNext: {},
  PressedPrevious: {},
  PressedClose: {},
  PressedReveal: {},
  PressedFullScreen: {},
  ClickedHide: { pollId: PollId, text: Schema.String },
  CompletedAction: { result: ActionResult },
  ReceivedSnapshot: { snapshot: PresenterSnapshot }
})

/** Puts the whole page in full screen, for projecting. Needs a key press or click just before. */
const EnterFullScreen = Command.make("workshop/EnterFullScreen", { args: {} }, () =>
  Effect.promise(() => document.documentElement.requestFullscreen().catch(() => undefined)).pipe(
    Effect.as(Component.noop)
  )
)

/**
 * The full-screen Presenter View of one Presentation, to project in the room.
 * It starts on the join screen (join URL and QR code). The right and left
 * arrows (or a clicker's Page Down and Page Up) activate the next or previous
 * Poll and show its results live; `J` closes the Active Poll and goes back to
 * the join screen; `R` reveals Hidden Results; `F` enters full screen.
 * Clicking a Word Cloud entry's × hides it.
 */
export const PresenterPage = Html.component({
  name: "PresenterPage",
  props: Props,
  model: Model,
  message: Message,
  queries: {
    presenter: { query: GetPresenter, args: ($) => ({ presentationId: $.props.presentationId }) },
    presentations: { query: GetPresentations, args: () => ({}) }
  }
})
  .make({
    init: (): Model => ({ live: null, lastShown: null, error: null }),
    update: ($, message) => {
      const complete = (result: ActionResult) => Message.CompletedAction({ result })
      const presentation = findPresentation(
        AsyncResult.getOrElse($.queries.presentations, () => []),
        $.props.presentationId
      )
      const snapshot = Option.getOrNull(
        LiveStream.newest(Option.flatten(AsyncResult.value($.queries.presenter)), Option.fromNullishOr($.model.live))
      )
      const activePoll = snapshot?.activePoll ?? null

      switch (message._tag) {
        case "PressedNext":
        case "PressedPrevious": {
          if (presentation === undefined) return $.model
          const from = activePoll?.pollId ?? $.model.lastShown
          const direction = message._tag === "PressedNext" ? "next" : "previous"
          const maybeTarget = stepPoll(
            presentation.polls.map((poll) => poll.id),
            Option.fromNullishOr(from),
            direction
          )
          if (Option.isNone(maybeTarget)) return $.model
          const target = maybeTarget.value
          return $.set({ ...$.model, lastShown: target, error: null }).run(
            Command.map(StepPoll.make({ direction, maybeFrom: Option.fromNullishOr(from), to: target }), complete)
          )
        }
        case "PressedClose":
          if (activePoll === null) return $.model
          return $.set({ ...$.model, error: null }).run(
            Command.map(ClosePoll.make({ pollId: activePoll.pollId }), complete)
          )
        case "PressedReveal":
          if (activePoll === null || !activePoll.hidden) return $.model
          return $.set({ ...$.model, error: null }).run(
            Command.map(RevealResults.make({ pollId: activePoll.pollId }), complete)
          )
        case "PressedFullScreen":
          return $.set($.model).run(EnterFullScreen.make({}))
        case "ClickedHide":
          return $.set({ ...$.model, error: null }).run(
            Command.map(HideEntry.make({ pollId: message.pollId, text: message.text }), complete)
          )
        case "CompletedAction":
          return message.result.ok ? $.model : { ...$.model, error: message.result.error }
        case "ReceivedSnapshot": {
          if (!LiveStream.isNewer(message.snapshot, Option.fromNullishOr($.model.live))) return $.model
          const shown = message.snapshot.activePoll?.pollId ?? $.model.lastShown
          return { ...$.model, live: message.snapshot, lastShown: shown }
        }
      }
    },
    subscriptions: ({ props }) => [
      Subscription.make("live", props.presentationId, (presentationId) =>
        LiveStream.presenterSnapshots(PresentationId.make(presentationId)).pipe(
          Stream.map((snapshot) => Message.ReceivedSnapshot({ snapshot }))
        )
      ),
      HtmlSubscription.shortcuts([
        { key: "ArrowRight", message: Message.PressedNext() },
        { key: "PageDown", message: Message.PressedNext() },
        { key: "ArrowLeft", message: Message.PressedPrevious() },
        { key: "PageUp", message: Message.PressedPrevious() },
        { key: "j", message: Message.PressedClose() },
        { key: "r", message: Message.PressedReveal() },
        { key: "f", message: Message.PressedFullScreen() }
      ])
    ],
    view: (h, model) => {
      const joinScreen = (joinCode: string) => {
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
      }

      const refreshFailed = Option.getOrNull(refreshFailure(h.queries.presenter))
      const body = matchLoadable(h.queries.presenter, {
        onLoading: () => h.p.class("presenter-message").children("Loading..."),
        onFailure: (message) => h.p.class("presenter-message").attr("role", "alert").children(message),
        onValue: (maybeValue) => {
          if (Option.isNone(maybeValue)) {
            return h.p.class("presenter-message").children("That Presentation doesn't exist.")
          }
          // The newest snapshot, so a changed Join Code reaches the join screen live.
          const snapshot = LiveStream.newerOf(maybeValue.value, Option.fromNullishOr(model.live))
          const activePoll = snapshot.activePoll
          return activePoll === null
            ? joinScreen(snapshot.joinCode)
            : h.div.class("presenter-poll").children(
                h.h1.class("presenter-question").children(activePoll.question),
                resultsView(h, activePoll, {
                  onHide: (text) => Message.ClickedHide({ pollId: activePoll.pollId, text })
                })
              )
        }
      })

      return h.main
        .class("presenter")
        .children(
          body,
          h.footer
            .class("presenter-footer")
            .children(
              model.error !== null
                ? h.span.class("presenter-error").children(model.error)
                : refreshFailed !== null
                  ? h.span.class("presenter-error").attr("role", "status").children(staleText(refreshFailed))
                  : null,
              h.span.children("← → Poll · J join screen · R reveal results · F full screen"),
              h.a.attr("href", DASHBOARD_PATH).children("Dashboard")
            )
        )
    }
  })
  .pipe(
    Component.provide([
      GetPresenter.layer,
      GetPresentations.layer,
      StepPoll.layer,
      ClosePoll.layer,
      HideEntry.layer,
      RevealResults.layer,
      LiveStream.LiveStreamLayer
    ])
  )

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function findPresentation(
  presentations: ReadonlyArray<Presentation>,
  presentationId: PresentationId
): Presentation | undefined {
  return presentations.find((presentation) => presentation.id === presentationId)
}
