/**
 * Presentations and their Polls, as the API returns them.
 */
import { Schema } from "effect"

export const MIN_POLL_OPTIONS = 2
export const MAX_POLL_OPTIONS = 10

export const PresentationId = Schema.Int.pipe(Schema.brand("PresentationId"))
export type PresentationId = typeof PresentationId.Type

export const PollId = Schema.Int.pipe(Schema.brand("PollId"))
export type PollId = typeof PollId.Type

export const PollOptionId = Schema.Int.pipe(Schema.brand("PollOptionId"))
export type PollOptionId = typeof PollOptionId.Type

/** Draft: never activated. Active: the one Poll open for Responses. Closed: not accepting Responses. */
export const PollStatus = Schema.Literals(["draft", "active", "closed"])
export type PollStatus = typeof PollStatus.Type

export class PollOption extends Schema.Class<PollOption>("PollOption")({
  id: PollOptionId,
  label: Schema.String
}) {}

export class Poll extends Schema.Class<Poll>("Poll")({
  id: PollId,
  presentationId: PresentationId,
  kind: Schema.Literal("multipleChoice"),
  question: Schema.String,
  options: Schema.Array(PollOption),
  status: PollStatus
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
