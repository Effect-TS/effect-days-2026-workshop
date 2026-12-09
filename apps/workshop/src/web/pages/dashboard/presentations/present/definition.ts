import { ActionFailure } from "#domain"
import { GetPresentations, LivePresenter } from "#queries"
import { PollId, PresentationId } from "@workshop/domain"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { type Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

export const PresenterPageProps = Schema.Struct({
  presentationId: PresentationId
})
export type PresenterPageProps = typeof PresenterPageProps.Type

export const PresenterPageModel = Schema.Struct({
  maybeLastShown: Schema.Option(PollId),
  maybeFailure: Schema.Option(ActionFailure),
  /** Ticks only while the Active Poll has a timer. */
  maybeNow: Schema.Option(Schema.Int)
})
export type PresenterPageModel = typeof PresenterPageModel.Type

export const PresenterPageMessage = UiSchema.TaggedEnum({
  PressedNext: {},
  PressedPrevious: {},
  PressedClose: {},
  PressedReveal: {},
  PressedFullScreen: {},
  PressedToggleTheme: {},
  ClickedHide: { pollId: PollId, text: Schema.String },
  ShowedPoll: { pollId: PollId },
  FailedPollAction: { failure: ActionFailure },
  TickedClock: { now: Schema.Int }
})
export type PresenterPageMessage = typeof PresenterPageMessage.Type

export const PresenterPageDef = Html.component({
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

export type PresenterPageUpdate = Component.Update<
  PresenterPageModel,
  PresenterPageMessage,
  never,
  PresenterPageProps,
  {
    readonly presenter: Component.QueryOne<typeof LivePresenter>
    readonly presentations: Component.QueryOne<typeof GetPresentations>
  }
>
