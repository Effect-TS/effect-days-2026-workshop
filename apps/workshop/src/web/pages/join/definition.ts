import { ActionFailure, ParticipantView } from "#domain"
import { LiveParticipant, LiveResults } from "#queries"
import { AppRoute } from "#routes"
import {
  type ParticipantSnapshot,
  PollId,
  PollOptionId
} from "@workshop/domain"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { type Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

const JoinRoute = AppRoute.subset(["Join"])

export const ParticipantPageProps = Schema.Struct({ route: JoinRoute })
export type ParticipantPageProps = typeof ParticipantPageProps.Type

/**
 * Joining with the Join Code from the URL (`/join?code=<Join Code>`), which
 * sets the Participant cookie. Without a code the existing cookie decides.
 */
export const JoinAttempt = UiSchema.TaggedEnum({
  /** The code is being sent. */
  Joining: {},
  /** No code, or the code was taken: the cookie decides. */
  Settled: {},
  /** The code was wrong, or the request failed. */
  Refused: {}
})
export type JoinAttempt = typeof JoinAttempt.Type

export const ParticipantPageModel = Schema.Struct({
  join: JoinAttempt,
  /** The Word Cloud entry being typed, and the Poll it's for. None shows the saved entry. */
  maybeEntryDraft: Schema.Option(
    Schema.Struct({ pollId: PollId, text: Schema.String })
  ),
  /** The Poll whose answer form the Participant reopened to change their Response. */
  maybeEditing: Schema.Option(PollId),
  /** Why the last answer didn't count. */
  maybeFailure: Schema.Option(ActionFailure)
})
export type ParticipantPageModel = typeof ParticipantPageModel.Type

export const ParticipantPageMessage = UiSchema.TaggedEnum({
  SucceededJoinWithCode: {},
  FailedJoinWithCode: {},
  ToggledOption: { pollId: PollId, optionId: PollOptionId },
  UpdatedEntry: { pollId: PollId, text: Schema.String },
  SubmittedEntryForm: { pollId: PollId, text: Schema.String },
  ClickedChangeAnswer: { pollId: PollId },
  SucceededRespond: { pollId: PollId },
  FailedRespond: { pollId: PollId, failure: ActionFailure }
})
export type ParticipantPageMessage = typeof ParticipantPageMessage.Type

/** The Participant's snapshot while they're joined. */
export const joinedSnapshot = (
  view: ParticipantView
): Option.Option<ParticipantSnapshot> =>
  ParticipantView.is("Joined")(view)
    ? Option.some(view.snapshot)
    : Option.none()

export const ParticipantPageDef = Html.component({
  name: "ParticipantPage",
  props: ParticipantPageProps,
  model: ParticipantPageModel,
  message: ParticipantPageMessage,
  queries: {
    // Waits for a join with the URL's code, so the cookie it sets is the one read.
    participant: {
      query: LiveParticipant,
      args: (
        { model }
      ) => (JoinAttempt.is("Settled")(model.join) ? {} : undefined)
    },
    results: {
      query: LiveResults,
      // Open while a Poll is active, not only once answered, so the results
      // are ready (and follow the answer optimistically) when the page shows them.
      args: ({ queries }) =>
        AsyncResult.value(queries.participant).pipe(
          Option.flatMap(joinedSnapshot),
          Option.flatMapNullishOr((snapshot) => snapshot.activePoll),
          Option.map((poll) => ({ pollId: poll.id })),
          Option.getOrUndefined
        )
    }
  }
})

/** `$` in the page's update handlers, for the update helpers they compose. */
export type ParticipantPageUpdate = Component.Update<
  ParticipantPageModel,
  ParticipantPageMessage,
  never,
  ParticipantPageProps,
  {
    readonly participant: Component.QueryOne<typeof LiveParticipant>
    readonly results: Component.QueryOne<typeof LiveResults>
  }
>
