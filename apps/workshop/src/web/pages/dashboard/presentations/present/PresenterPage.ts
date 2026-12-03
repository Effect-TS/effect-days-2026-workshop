import { matchLoadable, refreshFailure, staleText } from "#components/Loadable"
import { ResultsView } from "#components/ResultsView"
import { ActionFailure, actionFailureText } from "#domain/Action"
import { encodeQrMatrix } from "#domain/QrCode"
import { GetPresentations } from "#queries/GetPresentations"
import { LivePresenter } from "#queries/LivePresenter"
import {
  joinUrl,
  PollId,
  PresentationId,
  type PresenterDirection,
  stepPoll
} from "@workshop/domain"
import { Array, Effect, Layer, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema, type UiStruct } from "effect/ui"
import { Html, HtmlSubscription } from "effect/ui/html"
import {
  ApiClient,
  failingWithActionFailure
} from "../../../../api/services/ApiClient.ts"
import { LiveStream } from "../../../../live/services/LiveStream.ts"
import { PollControls } from "../../../../presentations/services/PollControls.ts"
import { AppRoute } from "../../../../routes.ts"
import { annotated, Attr } from "../../../../telemetry/Spans.ts"

export const PresenterPageProps = Schema.Struct({
  presentationId: PresentationId
})

export const PresenterPageModel = Schema.Struct({
  /** The Poll last on screen, so the right arrow from the join screen goes on from there. */
  maybeLastShown: Schema.Option(PollId),
  /** Why the last action failed, shown in the footer until the next one. */
  maybeFailure: Schema.Option(ActionFailure)
})
export type PresenterPageModel = typeof PresenterPageModel.Type

export const PresenterPageMessage = UiSchema.TaggedEnum({
  PressedNext: {},
  PressedPrevious: {},
  PressedClose: {},
  PressedReveal: {},
  PressedFullScreen: {},
  ClickedHide: { pollId: PollId, text: Schema.String },
  /** The live snapshot shows this Poll as the Active one. */
  ShowedPoll: { pollId: PollId },
  SucceededStepPoll: {},
  FailedStepPoll: { failure: ActionFailure },
  SucceededClosePoll: {},
  FailedClosePoll: { failure: ActionFailure },
  SucceededHideEntry: {},
  FailedHideEntry: { failure: ActionFailure },
  SucceededRevealResults: {},
  FailedRevealResults: { failure: ActionFailure }
})
export type PresenterPageMessage = typeof PresenterPageMessage.Type

/**
 * The arrows: activates `to`, the Poll after or before `maybeFrom` (the Poll
 * on screen or last shown, or none when none has been), traced as
 * `web.PresenterPage.navigate`.
 */
export class StepPoll
  extends Command.Service<StepPoll>()("presenter/StepPoll", {
    args: {
      direction: Schema.Literals(["next", "previous"]),
      maybeFrom: Schema.Option(PollId),
      to: PollId
    },
    success: PresenterPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ direction, maybeFrom, to }) =>
        client.facilitator.activatePoll({ params: { pollId: to } }).pipe(
          Effect.withSpan("web.PresenterPage.navigate", {
            // No `from`: no Poll had been shown yet.
            attributes: {
              "workshop.presenter.direction": direction,
              ...Option.match(maybeFrom, {
                onNone: () => ({}),
                onSome: (from) => ({ "workshop.presenter.from": from })
              }),
              "workshop.presenter.to": to
            }
          }),
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => PresenterPageMessage.SucceededStepPoll(),
            onFailure: (failure) =>
              PresenterPageMessage.FailedStepPoll({ failure })
          }),
          annotated({ [Attr.pollId]: to })
        )
    })
  )
}

export class ClosePoll
  extends Command.Service<ClosePoll>()("presenter/ClosePoll", {
    args: { pollId: PollId },
    success: PresenterPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return ({ pollId }) =>
        polls.close(pollId).pipe(
          Effect.match({
            onSuccess: () => PresenterPageMessage.SucceededClosePoll(),
            onFailure: (failure) =>
              PresenterPageMessage.FailedClosePoll({ failure })
          })
        )
    })
  )
}

/** Leaves a Word Cloud entry out of the results. The page updates over its live stream. */
export class HideEntry
  extends Command.Service<HideEntry>()("presenter/HideEntry", {
    args: { pollId: PollId, text: Schema.String },
    success: PresenterPageMessage
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return (options) =>
        polls.hideEntry(options).pipe(
          Effect.match({
            onSuccess: () => PresenterPageMessage.SucceededHideEntry(),
            onFailure: (failure) =>
              PresenterPageMessage.FailedHideEntry({ failure })
          })
        )
    })
  )
}

export class RevealResults
  extends Command.Service<RevealResults>()("presenter/RevealResults", {
    args: { pollId: PollId },
    success: PresenterPageMessage,
    invalidates: () => [GetPresentations]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const polls = yield* PollControls

      return ({ pollId }) =>
        polls.revealResults(pollId).pipe(
          Effect.match({
            onSuccess: () => PresenterPageMessage.SucceededRevealResults(),
            onFailure: (failure) =>
              PresenterPageMessage.FailedRevealResults({ failure })
          })
        )
    })
  )
}

/** Puts the whole page in full screen, for projecting. Needs a key press or click just before. */
export const EnterFullScreen = Command.make(
  "workshop/EnterFullScreen",
  { args: {} },
  () =>
    Effect.promise(() =>
      document.documentElement.requestFullscreen().catch(() => undefined)
    ).pipe(
      Effect.as(Component.noop)
    )
)

const PresenterPageDef = Html.component({
  name: "PresenterPage",
  props: PresenterPageProps,
  model: PresenterPageModel,
  message: PresenterPageMessage,
  queries: {
    presenter: {
      query: LivePresenter,
      args: ({ props }) => ({ presentationId: props.presentationId }),
      onChange: (result) =>
        Option.flatten(AsyncResult.value(result)).pipe(
          Option.flatMapNullishOr((snapshot) => snapshot.activePoll),
          Option.map((activePoll) =>
            PresenterPageMessage.ShowedPoll({ pollId: activePoll.pollId })
          ),
          Option.getOrUndefined
        )
    },
    presentations: { query: GetPresentations, args: () => ({}) }
  }
})

const failed = (failure: ActionFailure) =>
  ({ maybeFailure: Option.some(failure) }) satisfies UiStruct.EvolveFields<
    PresenterPageModel
  >

/** A new action starts: the last failure goes. */
const cleared = { maybeFailure: Option.none() } satisfies UiStruct.EvolveFields<
  PresenterPageModel
>

/** Steps to the Poll after or before the one on screen, or the one last shown. */
const stepped = PresenterPageDef.update(($, message) => {
  const direction: PresenterDirection =
    PresenterPageMessage.is("PressedNext")(message) ? "next" : "previous"
  const maybePresentation = AsyncResult.value($.queries.presentations).pipe(
    Option.flatMap(
      Array.findFirst((presentation) =>
        presentation.id === $.props.presentationId
      )
    )
  )
  const maybeFrom = Option.orElse(
    Option.map(activePoll($.queries.presenter), (poll) => poll.pollId),
    () => $.model.maybeLastShown
  )
  const maybeTarget = Option.flatMap(
    maybePresentation,
    (presentation) =>
      stepPoll(
        Array.map(presentation.polls, (poll) => poll.id),
        maybeFrom,
        direction
      )
  )

  return Option.match(maybeTarget, {
    onNone: () => $.model,
    onSome: (target) =>
      $.evolve({
        maybeLastShown: Option.some(target),
        maybeFailure: Option.none()
      }).run(
        StepPoll.make({ direction, maybeFrom, to: target })
      )
  })
})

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
        h.rect.attrs({
          width: String(qr.size),
          height: String(qr.size),
          fill: "#ffffff"
        }),
        h.path.attrs({
          d: Array.map(qr.cells, ({ x, y }) => `M${x} ${y}h1v1h-1z`).join(""),
          fill: "#000000"
        })
      )
  )
})

const footerNotice = PresenterPageDef.fragment((h, model: PresenterPageModel) =>
  Option.match(model.maybeFailure, {
    onSome: (failure) =>
      h.span.class("presenter-error").children(actionFailureText(failure)),
    onNone: () =>
      Option.match(refreshFailure(h.queries.presenter), {
        onNone: () => null,
        onSome: (message) =>
          h.span.class("presenter-error").attr("role", "status").children(
            staleText(message)
          )
      })
  })
)

/**
 * The full-screen Presenter View of one Presentation, to project in the room.
 * It starts on the join screen (join URL and QR code). The right and left
 * arrows (or a clicker's Page Down and Page Up) activate the next or previous
 * Poll and show its results live; `J` closes the Active Poll and goes back to
 * the join screen; `R` reveals Hidden Results; `F` enters full screen.
 * Clicking a Word Cloud entry's × hides it.
 */
export const PresenterPageNoDeps = PresenterPageDef.make({
  init: () => ({ maybeLastShown: Option.none(), maybeFailure: Option.none() }),
  update: {
    PressedNext: stepped,

    PressedPrevious: stepped,

    PressedClose: ($) =>
      Option.match(activePoll($.queries.presenter), {
        onNone: () => $.model,
        onSome: (poll) =>
          $.evolve(cleared).run(ClosePoll.make({ pollId: poll.pollId }))
      }),

    PressedReveal: ($) =>
      Option.match(
        Option.filter(activePoll($.queries.presenter), (poll) => poll.hidden),
        {
          onNone: () => $.model,
          onSome: (poll) =>
            $.evolve(cleared).run(RevealResults.make({ pollId: poll.pollId }))
        }
      ),

    PressedFullScreen: ($) => $.run(EnterFullScreen.make({})),

    ClickedHide: ($, { pollId, text }) =>
      $.evolve(cleared).run(HideEntry.make({ pollId, text })),

    ShowedPoll: ($, { pollId }) =>
      $.evolve({ maybeLastShown: Option.some(pollId) }),

    SucceededStepPoll: ($) => $.model,

    FailedStepPoll: ($, { failure }) => $.evolve(failed(failure)),

    SucceededClosePoll: ($) => $.model,

    FailedClosePoll: ($, { failure }) => $.evolve(failed(failure)),

    SucceededHideEntry: ($) => $.model,

    FailedHideEntry: ($, { failure }) => $.evolve(failed(failure)),

    SucceededRevealResults: ($) => $.model,

    FailedRevealResults: ($, { failure }) => $.evolve(failed(failure))
  },
  subscriptions: () => [
    HtmlSubscription.shortcuts([
      { key: "ArrowRight", message: PresenterPageMessage.PressedNext() },
      { key: "PageDown", message: PresenterPageMessage.PressedNext() },
      { key: "ArrowLeft", message: PresenterPageMessage.PressedPrevious() },
      { key: "PageUp", message: PresenterPageMessage.PressedPrevious() },
      { key: "j", message: PresenterPageMessage.PressedClose() },
      { key: "r", message: PresenterPageMessage.PressedReveal() },
      { key: "f", message: PresenterPageMessage.PressedFullScreen() }
    ])
  ],
  view: (h, model) => {
    const body = matchLoadable(h.queries.presenter, {
      onLoading: () => h.p.class("presenter-message").children("Loading..."),
      onFailure: (message) =>
        h.p.class("presenter-message").attr("role", "alert").children(message),
      onValue: Option.match({
        onNone: () =>
          h.p.class("presenter-message").children(
            "That Presentation doesn't exist."
          ),
        onSome: (snapshot) =>
          Option.match(Option.fromNullishOr(snapshot.activePoll), {
            onNone: () => joinScreen(h, snapshot.joinCode),
            onSome: (poll) =>
              h.div.class("presenter-poll").children(
                h.h1.class("presenter-question").children(poll.question),
                ResultsView(h, poll, {
                  onHide: (text) =>
                    PresenterPageMessage.ClickedHide({
                      pollId: poll.pollId,
                      text
                    })
                })
              )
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
              "← → Poll · J join screen · R reveal results · F full screen"
            ),
            h.a.attr("href", AppRoute.Dashboard.href()).children("Dashboard")
          )
      )
  }
})

export const PresenterPage = PresenterPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      LivePresenter.layer,
      GetPresentations.layer,
      StepPoll.layer,
      Layer.mergeAll(ClosePoll.layer, HideEntry.layer, RevealResults.layer)
        .pipe(Layer.provide(PollControls.layer))
    ).pipe(Layer.provide(LiveStream.layer), Layer.provide(ApiClient.layer))
  )
)

/** The Active Poll's results in the newest Presenter snapshot. */
function activePoll(presenter: LivePresenterResult) {
  return Option.flatten(AsyncResult.value(presenter)).pipe(
    Option.flatMapNullishOr((snapshot) => snapshot.activePoll)
  )
}

type LivePresenterResult = AsyncResult.AsyncResult<
  typeof LivePresenter.success.Type,
  typeof LivePresenter.error.Type
>
