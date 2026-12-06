import { Schema } from "effect"

export const MIN_POLL_OPTIONS = 2
export const MAX_POLL_OPTIONS = 10
export const MAX_ENTRY_LENGTH = 40

export const PresentationId = Schema.Int.pipe(Schema.brand("PresentationId"))
export type PresentationId = typeof PresentationId.Type

export const PollId = Schema.Int.pipe(Schema.brand("PollId"))
export type PollId = typeof PollId.Type

export const PollOptionId = Schema.Int.pipe(Schema.brand("PollOptionId"))
export type PollOptionId = typeof PollOptionId.Type

export const PollStatus = Schema.Literals(["draft", "active", "closed"])
export type PollStatus = typeof PollStatus.Type

export const PollKind = Schema.Literals(["multipleChoice", "wordCloud"])
export type PollKind = typeof PollKind.Type

export const ResultsVisibility = Schema.Literals([
  "shown",
  "hidden",
  "revealed"
])
export type ResultsVisibility = typeof ResultsVisibility.Type

export const MAX_TIMED_POLL_SECONDS = 60 * 60

/** How long a Timed Poll stays active before it closes. */
export const TimedPollSeconds = Schema.Int.check(
  Schema.isBetween({ minimum: 1, maximum: MAX_TIMED_POLL_SECONDS })
)

/** A Timed Poll's running timer. */
export const RunningTimer = Schema.Struct({
  /** When the Poll closes, in epoch milliseconds. */
  closesAt: Schema.Int,
  /** The time limit it started with. */
  seconds: TimedPollSeconds
})
export type RunningTimer = typeof RunningTimer.Type

export const PollOption = Schema.Struct({
  id: PollOptionId,
  label: Schema.String
})
export type PollOption = typeof PollOption.Type

export const Poll = Schema.Struct({
  id: PollId,
  presentationId: PresentationId,
  kind: PollKind,
  question: Schema.String,
  options: Schema.Array(PollOption),
  status: PollStatus,
  responseCount: Schema.Int,
  resultsVisibility: ResultsVisibility,
  /** Set only while the Poll is active with a timer running. */
  timer: Schema.NullOr(RunningTimer)
})
export type Poll = typeof Poll.Type

export const Presentation = Schema.Struct({
  id: PresentationId,
  title: Schema.String,
  polls: Schema.Array(Poll)
})
export type Presentation = typeof Presentation.Type

export class InvalidPresentation extends Schema.TaggedError<
  InvalidPresentation,
  { readonly brand: unique symbol }
>()(
  "InvalidPresentation",
  { message: Schema.String },
  { httpApiStatus: 400 }
) {}

export const InvalidPollReason = Schema.TaggedUnion({
  QuestionLength: { max: Schema.Int },
  OptionCount: { min: Schema.Int, max: Schema.Int },
  OptionLabelLength: { max: Schema.Int },
  WordCloudHasOptions: {},
  PollOrderMismatch: {},
  EntryLength: { max: Schema.Int },
  NotWordCloud: {}
})
export type InvalidPollReason = typeof InvalidPollReason.Type

export class InvalidPoll
  extends Schema.TaggedError<InvalidPoll, { readonly brand: unique symbol }>()(
    "InvalidPoll",
    { reason: InvalidPollReason },
    { httpApiStatus: 400 }
  )
{}

export class PresentationNotFound extends Schema.TaggedError<
  PresentationNotFound,
  { readonly brand: unique symbol }
>()(
  "PresentationNotFound",
  { message: Schema.String },
  { httpApiStatus: 404 }
) {}

export class PollHasResponses extends Schema.TaggedError<
  PollHasResponses,
  { readonly brand: unique symbol }
>()(
  "PollHasResponses",
  { message: Schema.String },
  { httpApiStatus: 409 }
) {}

export class PollNotFound
  extends Schema.TaggedError<PollNotFound, { readonly brand: unique symbol }>()(
    "PollNotFound",
    { message: Schema.String },
    { httpApiStatus: 404 }
  )
{}

export const OptionResult = Schema.Struct({
  id: PollOptionId,
  label: Schema.String,
  count: Schema.optionalKey(Schema.Int)
})
export type OptionResult = typeof OptionResult.Type

export const EntryResult = Schema.Struct({
  text: Schema.String,
  count: Schema.Int
})
export type EntryResult = typeof EntryResult.Type

export const ResultsSnapshot = Schema.Struct({
  pollId: PollId,
  status: PollStatus,
  kind: PollKind,
  question: Schema.String,
  hidden: Schema.Boolean,
  options: Schema.Array(OptionResult),
  entries: Schema.Array(EntryResult),
  total: Schema.Int,
  /** As on `Poll`: the running Timed Poll's timer. */
  timer: Schema.NullOr(RunningTimer),
  revision: Schema.Int
})
export type ResultsSnapshot = typeof ResultsSnapshot.Type
