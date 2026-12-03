import { ClosePoll, HideEntry, RevealResults } from "#commands"
import type { LoadError } from "#domain"
import {
  type PresenterDirection,
  type PresenterSnapshot,
  stepPoll
} from "@workshop/domain"
import { Array, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { EnterFullScreen, reportFailure, StepPoll } from "./commands.ts"
import {
  PresenterPageDef,
  PresenterPageMessage,
  type PresenterPageUpdate
} from "./definition.ts"

/** The Active Poll's results in the newest Presenter snapshot. */
const activePoll = (
  presenter: AsyncResult.AsyncResult<
    Option.Option<PresenterSnapshot>,
    LoadError
  >
) =>
  Option.flatten(AsyncResult.value(presenter)).pipe(
    Option.flatMapNullishOr((snapshot) => snapshot.activePoll)
  )

/** An action starts: the last one's failure no longer applies. */
const startedAction = ($: PresenterPageUpdate) =>
  $.evolve({ maybeFailure: Option.none() })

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
      startedAction($).evolve({ maybeLastShown: Option.some(target) }).run(
        StepPoll.make({ direction, maybeFrom, to: target }).pipe(reportFailure)
      )
  })
})

export const update = PresenterPageDef.update({
  PressedNext: stepped,

  PressedPrevious: stepped,

  PressedClose: ($) =>
    Option.match(activePoll($.queries.presenter), {
      onNone: () => $.model,
      onSome: (poll) =>
        startedAction($).run(
          ClosePoll.make({ pollId: poll.pollId }).pipe(reportFailure)
        )
    }),

  PressedReveal: ($) =>
    Option.match(
      Option.filter(activePoll($.queries.presenter), (poll) => poll.hidden),
      {
        onNone: () => $.model,
        onSome: (poll) =>
          startedAction($).run(
            RevealResults.make({ pollId: poll.pollId }).pipe(reportFailure)
          )
      }
    ),

  PressedFullScreen: ($) => $.run(EnterFullScreen.make({})),

  ClickedHide: ($, { pollId, text }) =>
    startedAction($).run(HideEntry.make({ pollId, text }).pipe(reportFailure)),

  ShowedPoll: ($, { pollId }) =>
    $.evolve({ maybeLastShown: Option.some(pollId) }),

  FailedPollAction: ($, { failure }) =>
    $.evolve({ maybeFailure: Option.some(failure) })
})
