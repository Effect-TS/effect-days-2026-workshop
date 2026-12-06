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

const ParticipantRoute = AppRoute.subset(["Join", "Poll"])

export const ParticipantPageProps = Schema.Struct({ route: ParticipantRoute })
export type ParticipantPageProps = typeof ParticipantPageProps.Type

export const JoinAttempt = UiSchema.TaggedEnum({
  Joining: {},
  Settled: {},
  Refused: {}
})
export type JoinAttempt = typeof JoinAttempt.Type

export const ParticipantPageModel = Schema.Struct({
  join: JoinAttempt,
  maybeEntryDraft: Schema.Option(
    Schema.Struct({ pollId: PollId, text: Schema.String })
  ),
  maybeEditing: Schema.Option(PollId),
  maybeFailure: Schema.Option(ActionFailure),
  /** Ticks only while the Active Poll has a timer. */
  maybeNow: Schema.Option(Schema.Int)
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
  FailedRespond: { pollId: PollId, failure: ActionFailure },
  TickedClock: { now: Schema.Int }
})
export type ParticipantPageMessage = typeof ParticipantPageMessage.Type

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
