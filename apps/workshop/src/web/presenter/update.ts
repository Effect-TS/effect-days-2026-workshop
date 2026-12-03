import { Command } from "effect/ui"
import {
  type Presentation,
  type PresentationId,
  type PresenterDirection,
  type PresenterSnapshot,
  type ResultsSnapshot,
  stepPoll
} from "@workshop/domain"
import { Array, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { type ActionResult, ClosePoll, HideEntry, RevealResults, StepPoll } from "../Commands.ts"
import * as LiveStream from "../LiveStream.ts"
import { EnterFullScreen } from "./commands.ts"
import { Message, PresenterPageDef } from "./definition.ts"
import type { UpdateOf } from "../ui/UpdateOf.ts"

const complete = (result: ActionResult) => Message.CompletedAction({ result })

/** Activates the Poll after or before the one on screen (or the one last shown), if there is one. */
const pressedArrow = (direction: PresenterDirection) =>
  PresenterPageDef.update(($) => {
    const maybePresentation = findPresentation(
      AsyncResult.getOrElse($.queries.presentations, () => []),
      $.props.presentationId
    )
    const maybeFrom = findActivePoll($.queries.presenter, $.model.maybeLive).pipe(
      Option.map((activePoll) => activePoll.pollId),
      Option.orElse(() => $.model.maybeLastShown)
    )

    const maybeTarget = Option.flatMap(maybePresentation, (presentation) =>
      stepPoll(
        presentation.polls.map((poll) => poll.id),
        maybeFrom,
        direction
      )
    )

    return Option.match(maybeTarget, {
      onNone: () => $.model,
      onSome: (to) =>
        $.evolve({ maybeLastShown: Option.some(to), maybeError: Option.none() }).run(
          Command.map(StepPoll.make({ direction, maybeFrom, to }), complete)
        )
    })
  })

const handlers = PresenterPageDef.update({
  PressedNext: pressedArrow("next"),

  PressedPrevious: pressedArrow("previous"),

  PressedClose: ($) =>
    Option.match(findActivePoll($.queries.presenter, $.model.maybeLive), {
      onNone: () => $.model,
      onSome: (activePoll) =>
        $.evolve({ maybeError: Option.none() }).run(
          Command.map(ClosePoll.make({ pollId: activePoll.pollId }), complete)
        )
    }),

  PressedReveal: ($) =>
    Option.match(
      Option.filter(findActivePoll($.queries.presenter, $.model.maybeLive), (activePoll) => activePoll.hidden),
      {
        onNone: () => $.model,
        onSome: (activePoll) =>
          $.evolve({ maybeError: Option.none() }).run(
            Command.map(RevealResults.make({ pollId: activePoll.pollId }), complete)
          )
      }
    ),

  PressedFullScreen: ($) => $.run(EnterFullScreen.make({})),

  ClickedHide: ($, { pollId, text }) =>
    $.evolve({ maybeError: Option.none() }).run(Command.map(HideEntry.make({ pollId, text }), complete)),

  CompletedAction: ($, { result }) => (result.ok ? $.model : $.evolve({ maybeError: Option.some(result.error) })),

  ReceivedSnapshot: ($, { snapshot }) => {
    if (!LiveStream.isNewer(snapshot, $.model.maybeLive)) {
      return $.model
    }

    return $.evolve({
      maybeLive: Option.some(snapshot),
      maybeLastShown: (maybeLastShown) =>
        Option.fromNullishOr(snapshot.activePoll).pipe(
          Option.map((activePoll) => activePoll.pollId),
          Option.orElse(() => maybeLastShown)
        )
    })
  }
})

/** One handler per message, behind a named `$` type so the export's type can be written out. */
export function update($: UpdateOf<typeof PresenterPageDef>, message: typeof Message.Type) {
  return handlers($, message)
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function findPresentation(
  presentations: ReadonlyArray<Presentation>,
  presentationId: PresentationId
): Option.Option<Presentation> {
  return Array.findFirst(presentations, (presentation) => presentation.id === presentationId)
}

/** The Poll on screen, from the newest Presenter snapshot, whether it loaded or was pushed live. */
function findActivePoll<E>(
  presenter: AsyncResult.AsyncResult<Option.Option<PresenterSnapshot>, E>,
  maybeLive: Option.Option<PresenterSnapshot>
): Option.Option<ResultsSnapshot> {
  return LiveStream.newest(Option.flatten(AsyncResult.value(presenter)), maybeLive).pipe(
    Option.flatMapNullishOr((snapshot) => snapshot.activePoll)
  )
}
