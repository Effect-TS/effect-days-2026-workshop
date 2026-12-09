import { ClosePoll, HideEntry, RevealResults, ToggleTheme } from "#commands"
import type { LoadError } from "#domain"
import {
  type PresenterDirection,
  type PresenterSnapshot,
  stepPoll
} from "@workshop/domain"
import { Array, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command } from "effect/ui"
import { EnterFullScreen, reportFailure, StepPoll } from "./commands.ts"
import {
  PresenterPageDef,
  PresenterPageMessage,
  type PresenterPageUpdate
} from "./definition.ts"

const activePoll = (
  presenter: AsyncResult.AsyncResult<
    Option.Option<PresenterSnapshot>,
    LoadError
  >
) =>
  Option.flatten(AsyncResult.value(presenter)).pipe(
    Option.flatMapNullishOr((snapshot) => snapshot.activePoll)
  )

const startedAction = ($: PresenterPageUpdate) =>
  $.evolve({ maybeFailure: Option.none() })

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
      startedAction($)
        .evolve({ maybeLastShown: Option.some(target) })
        .run(
          StepPoll.make({ direction, maybeFrom, to: target }).pipe(
            reportFailure
          )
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

  PressedToggleTheme: ($) => $.run(ToggleTheme.make({}).pipe(Command.asNoop)),

  ClickedHide: ($, { pollId, text }) =>
    startedAction($).run(HideEntry.make({ pollId, text }).pipe(reportFailure)),

  ShowedPoll: ($, { pollId }) =>
    $.evolve({ maybeLastShown: Option.some(pollId) }),

  FailedPollAction: ($, { failure }) =>
    $.evolve({ maybeFailure: Option.some(failure) }),

  TickedClock: ($, { now }) => $.evolve({ maybeNow: Option.some(now) })
})
