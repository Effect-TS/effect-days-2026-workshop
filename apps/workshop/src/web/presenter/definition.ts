import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { PollId, PresentationId, PresenterSnapshot } from "@workshop/domain"
import { Schema } from "effect"
import { ActionResult } from "../Commands.ts"
import { GetPresentations, GetPresenter } from "../Queries.ts"

export const Props = Schema.Struct({ presentationId: PresentationId })

export const Model = Schema.Struct({
  /** The newest Presenter snapshot pushed over the live stream. */
  maybeLive: Schema.Option(PresenterSnapshot),
  /** The Poll last on screen, so the right arrow from the join screen goes on from there. */
  maybeLastShown: Schema.Option(PollId),
  maybeError: Schema.Option(Schema.String)
})
export type Model = typeof Model.Type

export const Message = UiSchema.TaggedEnum({
  PressedNext: {},
  PressedPrevious: {},
  PressedClose: {},
  PressedReveal: {},
  PressedFullScreen: {},
  ClickedHide: { pollId: PollId, text: Schema.String },
  CompletedAction: { result: ActionResult },
  ReceivedSnapshot: { snapshot: PresenterSnapshot }
})

export const PresenterPageDef = Html.component({
  name: "PresenterPage",
  props: Props,
  model: Model,
  message: Message,
  queries: {
    presenter: { query: GetPresenter, args: ($) => ({ presentationId: $.props.presentationId }) },
    presentations: { query: GetPresentations, args: () => ({}) }
  }
})
