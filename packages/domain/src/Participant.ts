/**
 * Who a Participant is to the API, what the Participant View shows, and the
 * middleware that guards every Participant endpoint (ADR 0004).
 */
import { Context, Schema } from "effect"
import { HttpApiError, HttpApiMiddleware } from "effect/http-api"
import { PollId, PollOption, PollOptionId } from "./Polling.ts"

/** A random id, carried in the signed Participant cookie. Nothing else is known about a Participant. */
export const ParticipantId = Schema.String.pipe(Schema.brand("ParticipantId"))
export type ParticipantId = typeof ParticipantId.Type

/** The Participant making the current request, provided by `ParticipantAuthorization`. */
export class CurrentParticipant extends Context.Service<CurrentParticipant, ParticipantId>()(
  "workshop/CurrentParticipant"
) {}

/** Fails with `Unauthorized` unless the request carries a valid, unexpired Participant cookie. */
export class ParticipantAuthorization extends HttpApiMiddleware.Service<
  ParticipantAuthorization,
  { provides: CurrentParticipant }
>()("workshop/ParticipantAuthorization", {
  error: HttpApiError.Unauthorized
}) {}

/** The Active Poll as a Participant sees it: no results. */
export class ParticipantPoll extends Schema.Class<ParticipantPoll>("ParticipantPoll")({
  id: PollId,
  kind: Schema.Literal("multipleChoice"),
  question: Schema.String,
  options: Schema.Array(PollOption)
}) {}

/** The Participant's own Response to a Multiple Choice Poll. */
export class ParticipantResponse extends Schema.Class<ParticipantResponse>("ParticipantResponse")({
  pollId: PollId,
  optionId: PollOptionId
}) {}

/**
 * Everything the Participant View shows: the Active Poll, if any, and the
 * Participant's own Response to it. `revision` goes up with every change to
 * the Workshop, so a client can drop a snapshot older than the one it shows.
 */
export class ParticipantSnapshot extends Schema.Class<ParticipantSnapshot>("ParticipantSnapshot")({
  activePoll: Schema.NullOr(ParticipantPoll),
  response: Schema.NullOr(ParticipantResponse),
  revision: Schema.Int
}) {}

export class InvalidJoinCode extends Schema.TaggedError<InvalidJoinCode>()(
  "InvalidJoinCode",
  { message: Schema.String },
  { httpApiStatus: 400 }
) {}

export class PollNotActive extends Schema.TaggedError<PollNotActive>()(
  "PollNotActive",
  { message: Schema.String },
  { httpApiStatus: 409 }
) {}

export class InvalidResponse extends Schema.TaggedError<InvalidResponse>()(
  "InvalidResponse",
  { message: Schema.String },
  { httpApiStatus: 400 }
) {}
