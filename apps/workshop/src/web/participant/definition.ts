import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { PollId, PollOptionId, type ParticipantSnapshot } from "@workshop/domain"
import { Option, Schema } from "effect"
import { LiveParticipant, LiveResults, ParticipantView } from "../Queries.ts"
import { latestValue } from "../ui/Loadable.ts"

export const Props = Schema.Struct({
  /** True when the page was opened with a wrong Join Code. */
  joinFailed: Schema.Boolean
})

export const EntryDraft = Schema.Struct({ pollId: PollId, text: Schema.String })
export type EntryDraft = typeof EntryDraft.Type

export const Model = Schema.Struct({
  /** The Word Cloud entry being typed, and the Poll it's for. None shows the saved entry. */
  maybeEntryDraft: Schema.Option(EntryDraft),
  /** The Poll whose answer form the Participant reopened to change their Response. */
  maybeEditing: Schema.Option(PollId),
  maybeError: Schema.Option(Schema.String)
})
export type Model = typeof Model.Type

export const Message = UiSchema.TaggedEnum({
  ChoseOption: { pollId: PollId, optionId: PollOptionId },
  ChangedEntry: { pollId: PollId, text: Schema.String },
  SubmittedEntry: { pollId: PollId, text: Schema.String },
  ClickedChangeAnswer: { pollId: PollId },
  SucceededRespond: { pollId: PollId },
  FailedRespond: { pollId: PollId, error: Schema.String }
})

/** The Participant's snapshot, while they're joined. */
export const joinedSnapshot = (view: ParticipantView): Option.Option<ParticipantSnapshot> =>
  ParticipantView.match(view, {
    Joined: ({ snapshot }) => Option.some(snapshot),

    NotJoined: () => Option.none(),

    SignedOut: () => Option.none()
  })

export const ParticipantPageDef = Html.component({
  name: "ParticipantPage",
  props: Props,
  model: Model,
  message: Message,
  queries: {
    participant: { query: LiveParticipant, args: ({ props }) => (props.joinFailed ? undefined : {}) },
    results: {
      query: LiveResults,
      // Open while a Poll is active, not only once answered, so the results
      // are ready (and follow the answer optimistically) when the page shows them.
      args: ({ queries }) =>
        latestValue(queries.participant).pipe(
          Option.flatMap(joinedSnapshot),
          Option.flatMapNullishOr((snapshot) => snapshot.activePoll),
          Option.match({
            onNone: () => undefined,
            onSome: (poll) => ({ pollId: poll.id })
          })
        )
    }
  }
})
