import { matchLoadable, refreshFailure, staleText } from "#components/Loadable"
import { ResultsView } from "#components/ResultsView"
import { ActionResult } from "#domain/ActionResult"
import { encodeQrMatrix } from "#domain/QrCode"
import { GetPresentations } from "#queries/GetPresentations"
import { GetPresenter } from "#queries/GetPresenter"
import { GetResults } from "#queries/GetResults"
import { joinUrl, PollId, type Presentation, PresentationId, PresenterSnapshot, stepPoll } from "@workshop/domain"
import { Effect, Layer, Option, Schema, Stream } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html, HtmlSubscription } from "effect/ui/html"
import { makeApiClient, toActionResult } from "../../../../api/ApiClient.ts"
import * as LiveStream from "../../../../live/services/LiveStream.ts"
import { PollControls } from "../../../../presentations/services/PollControls.ts"
import { AppRoute } from "../../../../routes.ts"
import { annotated, Attr } from "../../../../telemetry/Spans.ts"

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

/**
 * The arrows: activates `to`, the Poll after or before `from` (the Poll on
 * screen or last shown, or null when none has been), traced as
 * `web.PresenterPage.navigate`.
 */
class StepPoll extends Command.Service<StepPoll>()("presenter/StepPoll", {
  args: { direction: Schema.Literals(["next", "previous"]), from: Schema.NullOr(PollId), to: PollId },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeApiClient

      return ({ direction, from, to }) =>
        client.facilitator.activatePoll({ params: { pollId: to } }).pipe(
          Effect.withSpan("web.PresenterPage.navigate", {
            // No `from`: no Poll had been shown yet.
            attributes: {
              "workshop.presenter.direction": direction,
              ...(from === null ? {} : { "workshop.presenter.from": from }),
              "workshop.presenter.to": to
            }
          }),
          toActionResult,
          annotated({ [Attr.pollId]: to })
        )
    })
  )
}

class ClosePoll extends Command.Service<ClosePoll>()("presenter/ClosePoll", {
  args: { pollId: PollId },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return ({ pollId }) => polls.close(pollId)
    })
  )
}

/** Leaves a Word Cloud entry out of the results. The page updates over its live stream. */
class HideEntry extends Command.Service<HideEntry>()("presenter/HideEntry", {
  args: { pollId: PollId, text: Schema.String },
  success: ActionResult,
  invalidates: () => [GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return (options) => polls.hideEntry(options)
    })
  )
}

class RevealResults extends Command.Service<RevealResults>()("presenter/RevealResults", {
  args: { pollId: PollId },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return ({ pollId }) => polls.revealResults(pollId)
    })
  )
}

/** Puts the whole page in full screen, for projecting. Needs a key press or click just before. */
const EnterFullScreen = Command.make(
  "workshop/EnterFullScreen",
  { args: {} },
  () =>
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
      const snapshot = LiveStream.newest(
        AsyncResult.getOrElse($.queries.presenter, () => null),
        $.model.live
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
            Command.map(StepPoll.make({ direction, from, to: target }), complete)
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
          if (!LiveStream.isNewer(message.snapshot, $.model.live)) return $.model
          const shown = message.snapshot.activePoll?.pollId ?? $.model.lastShown
          return { ...$.model, live: message.snapshot, lastShown: shown }
        }
      }
    },
    subscriptions: ({ props }) => [
      Subscription.make(
        "live",
        props.presentationId,
        (presentationId) =>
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

      const refreshFailed = refreshFailure(h.queries.presenter)
      const body = matchLoadable(h.queries.presenter, {
        onLoading: () => h.p.class("presenter-message").children("Loading..."),
        onFailure: (message) => h.p.class("presenter-message").attr("role", "alert").children(message),
        onValue: (value) => {
          if (value === null) {
            return h.p.class("presenter-message").children("That Presentation doesn't exist.")
          }
          // The newest snapshot, so a changed Join Code reaches the join screen live.
          const snapshot = LiveStream.newest(value, model.live)!
          const activePoll = snapshot.activePoll
          return activePoll === null
            ? joinScreen(snapshot.joinCode)
            : h.div.class("presenter-poll").children(
              h.h1.class("presenter-question").children(activePoll.question),
              ResultsView(h, activePoll, {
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
              h.a.attr("href", AppRoute.Dashboard.href()).children("Dashboard")
            )
        )
    }
  })
  .pipe(
    Component.provide([
      GetPresenter.layer,
      GetPresentations.layer,
      StepPoll.layer,
      Layer.mergeAll(ClosePoll.layer, HideEntry.layer, RevealResults.layer).pipe(Layer.provide(PollControls.layer)),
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
