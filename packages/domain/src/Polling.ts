/**
 * Presentations and their Polls, as the API returns them.
 */
import { Schema } from "effect"

export const MIN_POLL_OPTIONS = 2
export const MAX_POLL_OPTIONS = 10
/** A Word Cloud entry's length limit, after normalising. */
export const MAX_ENTRY_LENGTH = 40

export const PresentationId = Schema.Int.pipe(Schema.brand("PresentationId"))
export type PresentationId = typeof PresentationId.Type

export const PollId = Schema.Int.pipe(Schema.brand("PollId"))
export type PollId = typeof PollId.Type

export const PollOptionId = Schema.Int.pipe(Schema.brand("PollOptionId"))
export type PollOptionId = typeof PollOptionId.Type

/** Draft: never activated. Active: the one Poll open for Responses. Closed: not accepting Responses. */
export const PollStatus = Schema.Literals(["draft", "active", "closed"])
export type PollStatus = typeof PollStatus.Type

/** Multiple Choice: Participants pick one option. Word Cloud: Participants type one short entry. */
export const PollKind = Schema.Literals(["multipleChoice", "wordCloud"])
export type PollKind = typeof PollKind.Type

/**
 * Whether results views show a Poll's results. Shown: Hidden Results is off.
 * Hidden: only the total, until a Facilitator reveals them. Revealed: revealed
 * since Hidden Results was last turned on.
 */
export const ResultsVisibility = Schema.Literals([
  "shown",
  "hidden",
  "revealed"
])
export type ResultsVisibility = typeof ResultsVisibility.Type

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
  /** Empty for a Word Cloud Poll. */
  options: Schema.Array(PollOption),
  status: PollStatus,
  responseCount: Schema.Int,
  resultsVisibility: ResultsVisibility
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

/** Why a Poll, or a change to one, was refused. */
export const InvalidPollReason = Schema.TaggedUnion({
  /** The question is blank or longer than `max` characters. */
  QuestionLength: { max: Schema.Int },
  /** A Multiple Choice Poll has fewer than `min` or more than `max` options. */
  OptionCount: { min: Schema.Int, max: Schema.Int },
  /** An option label is blank or longer than `max` characters. */
  OptionLabelLength: { max: Schema.Int },
  /** A Word Cloud Poll was given options. */
  WordCloudHasOptions: {},
  /** A reorder didn't list each of the Presentation's Polls exactly once. */
  PollOrderMismatch: {},
  /** An entry to hide is blank or longer than `max` characters after normalising. */
  EntryLength: { max: Schema.Int },
  /** Only a Word Cloud Poll has entries to hide. */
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

/** A Poll's options can't change while it has Responses; clearing them unlocks it. */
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

/**
 * One option of a Multiple Choice Poll with how many Responses chose it.
 * `count` is left out while results are hidden.
 */
export const OptionResult = Schema.Struct({
  id: PollOptionId,
  label: Schema.String,
  count: Schema.optionalKey(Schema.Int)
})
export type OptionResult = typeof OptionResult.Type

/** One distinct (normalised) Word Cloud entry with how many Participants gave it. */
export const EntryResult = Schema.Struct({
  text: Schema.String,
  count: Schema.Int
})
export type EntryResult = typeof EntryResult.Type

/**
 * A Poll's results as the Presenter View, a Slidev deck and the Dashboard show
 * them. `revision` goes up with every change, so clients can ignore older
 * snapshots. While `hidden` (Hidden Results on and not yet revealed) only the
 * total is sent: no per-option counts and no entries.
 */
export const ResultsSnapshot = Schema.Struct({
  pollId: PollId,
  status: PollStatus,
  kind: PollKind,
  question: Schema.String,
  hidden: Schema.Boolean,
  /** Multiple Choice only; empty for a Word Cloud Poll. */
  options: Schema.Array(OptionResult),
  /** Word Cloud only, most given first, hidden entries left out; empty for a Multiple Choice Poll. */
  entries: Schema.Array(EntryResult),
  /** Every Response to the Poll. */
  total: Schema.Int,
  revision: Schema.Int
})
export type ResultsSnapshot = typeof ResultsSnapshot.Type
