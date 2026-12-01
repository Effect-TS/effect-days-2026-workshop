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

export class PollOption extends Schema.Class<PollOption>("PollOption")({
  id: PollOptionId,
  label: Schema.String
}) {}

export class Poll extends Schema.Class<Poll>("Poll")({
  id: PollId,
  presentationId: PresentationId,
  kind: PollKind,
  question: Schema.String,
  /** Empty for a Word Cloud Poll. */
  options: Schema.Array(PollOption),
  status: PollStatus,
  responseCount: Schema.Int,
  /** Results views show only the total until a Facilitator reveals them. */
  hiddenResults: Schema.Boolean,
  /** Revealed since Hidden Results was last turned on. */
  resultsRevealed: Schema.Boolean
}) {}

export class Presentation extends Schema.Class<Presentation>("Presentation")({
  id: PresentationId,
  title: Schema.String,
  polls: Schema.Array(Poll)
}) {}

export class InvalidPresentation extends Schema.TaggedError<InvalidPresentation>()(
  "InvalidPresentation",
  { message: Schema.String },
  { httpApiStatus: 400 }
) {}

export class InvalidPoll extends Schema.TaggedError<InvalidPoll>()(
  "InvalidPoll",
  { message: Schema.String },
  { httpApiStatus: 400 }
) {}

export class PresentationNotFound extends Schema.TaggedError<PresentationNotFound>()(
  "PresentationNotFound",
  { message: Schema.String },
  { httpApiStatus: 404 }
) {}

/** A Poll's options can't change while it has Responses; clearing them unlocks it. */
export class PollHasResponses extends Schema.TaggedError<PollHasResponses>()(
  "PollHasResponses",
  { message: Schema.String },
  { httpApiStatus: 409 }
) {}

export class PollNotFound extends Schema.TaggedError<PollNotFound>()(
  "PollNotFound",
  { message: Schema.String },
  { httpApiStatus: 404 }
) {}

/**
 * One option of a Multiple Choice Poll with how many Responses chose it.
 * `count` is left out while results are hidden.
 */
export class OptionResult extends Schema.Class<OptionResult>("OptionResult")({
  id: PollOptionId,
  label: Schema.String,
  count: Schema.optionalKey(Schema.Int)
}) {}

/** One distinct (normalised) Word Cloud entry with how many Participants gave it. */
export class EntryResult extends Schema.Class<EntryResult>("EntryResult")({
  text: Schema.String,
  count: Schema.Int
}) {}

/**
 * A Poll's results as the Presenter View, the Embed and the Dashboard show
 * them. `revision` goes up with every change, so clients can ignore older
 * snapshots. While `hidden` (Hidden Results on and not yet revealed) only the
 * total is sent: no per-option counts and no entries.
 */
export class ResultsSnapshot extends Schema.Class<ResultsSnapshot>("ResultsSnapshot")({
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
}) {}
