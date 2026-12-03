/**
 * Who a Participant is to the API, what the Participant View shows, and the
 * middleware that guards every Participant endpoint (ADR 0004).
 */
import { Context, Schema } from "effect"
import { HttpApiError, HttpApiMiddleware } from "effect/http-api"
import { PollId, PollKind, PollOption, PollOptionId } from "./Polling.ts"

/** A random id, carried in the signed Participant cookie. Nothing else is known about a Participant. */
export const ParticipantId = Schema.String.pipe(Schema.brand("ParticipantId"))
export type ParticipantId = typeof ParticipantId.Type

/**
 * Which Join Code a Participant joined with. It goes up each time a
 * Facilitator changes the Join Code, which signs every Participant out.
 */
export const JoinCodeVersion = Schema.Int.pipe(Schema.brand("JoinCodeVersion"))
export type JoinCodeVersion = typeof JoinCodeVersion.Type

/** A Participant as their signed cookie names them: their id and the Join Code they joined with. */
export const Participant = Schema.Struct({
  id: ParticipantId,
  joinCodeVersion: JoinCodeVersion
})
export type Participant = typeof Participant.Type

/** The Participant making the current request, provided by `ParticipantAuthorization`. */
export class CurrentParticipant
  extends Context.Service<CurrentParticipant, Participant>()(
    "workshop/CurrentParticipant"
  )
{}

/**
 * Fails with `Unauthorized` unless the request carries a valid, unexpired
 * Participant cookie. Whether that cookie's Join Code is still the current
 * one is checked where the Workshop's state is (see {@link JoinCodeChanged}).
 */
export class ParticipantAuthorization extends HttpApiMiddleware.Service<
  ParticipantAuthorization,
  { provides: CurrentParticipant }
>()("workshop/ParticipantAuthorization", {
  error: HttpApiError.Unauthorized
}) {}

/** The Active Poll as a Participant sees it: no results. */
export const ParticipantPoll = Schema.Struct({
  id: PollId,
  kind: PollKind,
  question: Schema.String,
  options: Schema.Array(PollOption)
})
export type ParticipantPoll = typeof ParticipantPoll.Type

/** The Participant's own Response: the chosen option (Multiple Choice) or their normalised entry (Word Cloud). */
export const ParticipantResponse = Schema.Struct({
  pollId: PollId,
  optionId: Schema.NullOr(PollOptionId),
  text: Schema.NullOr(Schema.String)
})
export type ParticipantResponse = typeof ParticipantResponse.Type

/** The Response a Participant sends: an option id for a Multiple Choice Poll, or free text for a Word Cloud Poll. */
export const ResponseInput = Schema.Union([
  Schema.Struct({ optionId: PollOptionId }),
  Schema.Struct({ text: Schema.String })
])
export type ResponseInput = typeof ResponseInput.Type

/**
 * Everything the Participant View shows: the Active Poll, if any, and the
 * Participant's own Response to it. `revision` goes up with every change to
 * the Workshop, so a client can drop a snapshot older than the one it shows.
 */
export const ParticipantSnapshot = Schema.Struct({
  activePoll: Schema.NullOr(ParticipantPoll),
  response: Schema.NullOr(ParticipantResponse),
  revision: Schema.Int
})
export type ParticipantSnapshot = typeof ParticipantSnapshot.Type

/**
 * A Participant as the Dashboard lists them: their anonymous id and what
 * their Responses show. Only Participants who have responded are known.
 * Times are epoch milliseconds.
 */
export const ParticipantSummary = Schema.Struct({
  id: ParticipantId,
  responseCount: Schema.Int,
  lastActiveAt: Schema.Int
})
export type ParticipantSummary = typeof ParticipantSummary.Type

/** A Facilitator removed this Participant, so their Responses are no longer accepted. */
export class ParticipantRemoved extends Schema.TaggedError<
  ParticipantRemoved,
  { readonly brand: unique symbol }
>()(
  "ParticipantRemoved",
  { message: Schema.String },
  { httpApiStatus: 403 }
) {}

export class InvalidJoinCode extends Schema.TaggedError<
  InvalidJoinCode,
  { readonly brand: unique symbol }
>()(
  "InvalidJoinCode",
  { message: Schema.String },
  { httpApiStatus: 400 }
) {}

export class PollNotActive extends Schema.TaggedError<
  PollNotActive,
  { readonly brand: unique symbol }
>()(
  "PollNotActive",
  { message: Schema.String },
  { httpApiStatus: 409 }
) {}

/** Why a Response was refused. */
export const InvalidResponseReason = Schema.TaggedUnion({
  /** The Response is for another kind of Poll: an entry for a Multiple Choice Poll, or an option for a Word Cloud. */
  WrongResponseKind: { pollKind: PollKind },
  /** The option isn't one of this Poll's options. */
  UnknownOption: {},
  /** A Word Cloud entry is blank or longer than `max` characters after normalising. */
  EntryLength: { max: Schema.Int }
})
export type InvalidResponseReason = typeof InvalidResponseReason.Type

export class InvalidResponse extends Schema.TaggedError<
  InvalidResponse,
  { readonly brand: unique symbol }
>()(
  "InvalidResponse",
  { reason: InvalidResponseReason },
  { httpApiStatus: 400 }
) {}

/**
 * The Participant joined with a Join Code a Facilitator has since changed, so
 * they must join again. The API answers it as `Unauthorized`, like an expired
 * cookie; it is declared so it can cross Durable Object RPC.
 */
export class JoinCodeChanged extends Schema.TaggedError<
  JoinCodeChanged,
  { readonly brand: unique symbol }
>()(
  "JoinCodeChanged",
  { message: Schema.String },
  { httpApiStatus: 401 }
) {}
