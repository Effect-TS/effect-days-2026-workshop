import { Context, Schema } from "effect"
import { HttpApiError, HttpApiMiddleware } from "effect/http-api"
import {
  PollId,
  PollKind,
  PollOption,
  PollOptionId,
  RunningTimer
} from "./Polling.ts"

export const ParticipantId = Schema.String.pipe(Schema.brand("ParticipantId"))
export type ParticipantId = typeof ParticipantId.Type

export const JoinCodeVersion = Schema.Int.pipe(Schema.brand("JoinCodeVersion"))
export type JoinCodeVersion = typeof JoinCodeVersion.Type

export const Participant = Schema.Struct({
  id: ParticipantId,
  joinCodeVersion: JoinCodeVersion
})
export type Participant = typeof Participant.Type

export class CurrentParticipant
  extends Context.Service<CurrentParticipant, Participant>()(
    "workshop/CurrentParticipant"
  )
{}

/**
 * Doesn't check that the cookie's Join Code is still current: only the
 * Workshop's state can tell (see {@link JoinCodeChanged}).
 */
export class ParticipantAuthorization extends HttpApiMiddleware.Service<
  ParticipantAuthorization,
  { provides: CurrentParticipant }
>()("workshop/ParticipantAuthorization", {
  error: HttpApiError.Unauthorized
}) {}

export const ParticipantPoll = Schema.Struct({
  id: PollId,
  kind: PollKind,
  question: Schema.String,
  options: Schema.Array(PollOption),
  /** As on `Poll`: the running Timed Poll's timer. */
  timer: Schema.NullOr(RunningTimer)
})
export type ParticipantPoll = typeof ParticipantPoll.Type

export const ParticipantResponse = Schema.Struct({
  pollId: PollId,
  optionId: Schema.NullOr(PollOptionId),
  text: Schema.NullOr(Schema.String)
})
export type ParticipantResponse = typeof ParticipantResponse.Type

export const ResponseInput = Schema.Union([
  Schema.Struct({ optionId: PollOptionId }),
  Schema.Struct({ text: Schema.String })
])
export type ResponseInput = typeof ResponseInput.Type

export const ParticipantSnapshot = Schema.Struct({
  activePoll: Schema.NullOr(ParticipantPoll),
  response: Schema.NullOr(ParticipantResponse),
  revision: Schema.Int
})
export type ParticipantSnapshot = typeof ParticipantSnapshot.Type

export const ParticipantSummary = Schema.Struct({
  id: ParticipantId,
  responseCount: Schema.Int,
  lastActiveAt: Schema.Int
})
export type ParticipantSummary = typeof ParticipantSummary.Type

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

export const InvalidResponseReason = Schema.TaggedUnion({
  WrongResponseKind: { pollKind: PollKind },
  UnknownOption: {},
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
 * The API answers it as `Unauthorized`; it is declared so it can cross
 * Durable Object RPC.
 */
export class JoinCodeChanged extends Schema.TaggedError<
  JoinCodeChanged,
  { readonly brand: unique symbol }
>()(
  "JoinCodeChanged",
  { message: Schema.String },
  { httpApiStatus: 401 }
) {}
