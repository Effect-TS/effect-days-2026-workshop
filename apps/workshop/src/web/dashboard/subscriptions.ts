import { PollId, PresentationId } from "@workshop/domain"
import { Option, Stream } from "effect"
import { Subscription } from "effect/ui"
import * as LiveStream from "../LiveStream.ts"
import { DashboardPageDef, Message } from "./definition.ts"
import { selectedPoll, showing, withPresenter } from "./derived.ts"

/** The showing Presentation's live Presenter snapshots, and the selected Poll's live results. */
export const subscriptions = DashboardPageDef.subscriptions(({ props, model, queries }) => {
  const maybePresentation = showing(queries.presentations, props.maybePresentationId)
  const maybePoll = Option.flatMap(maybePresentation, (presentation) =>
    selectedPoll(presentation, withPresenter(model, { presentation, queries }))
  )

  return [
    ...Option.toArray(
      Option.map(maybePresentation, (presentation) =>
        Subscription.make("presentation", presentation.id, (presentationId) =>
          LiveStream.presenterSnapshots(PresentationId.make(presentationId)).pipe(
            Stream.map((snapshot) => Message.ReceivedPresenter({ snapshot }))
          )
        )
      )
    ),
    ...Option.toArray(
      Option.map(maybePoll, (poll) =>
        Subscription.make("poll", poll.id, (pollId) =>
          LiveStream.pollSnapshots(PollId.make(pollId)).pipe(
            Stream.map((snapshot) => Message.ReceivedPollResults({ snapshot }))
          )
        )
      )
    )
  ]
})
