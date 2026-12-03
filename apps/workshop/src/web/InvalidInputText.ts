/**
 * The words a person reads when the Workshop refuses a Poll or a Response:
 * the server sends each reason as data, and the web words it here.
 */
import { InvalidPollReason, InvalidResponseReason, type PollKind } from "@workshop/domain"
import { Match } from "effect"
import type { RespondError } from "./Commands.ts"

export const invalidPollText = InvalidPollReason.match({
  QuestionLength: ({ max }) => `A question must be 1 to ${max} characters.`,
  OptionCount: ({ min, max }) => `A Multiple Choice Poll needs ${min} to ${max} options.`,
  OptionLabelLength: ({ max }) => `Each option must be 1 to ${max} characters.`,
  WordCloudHasOptions: () => "A Word Cloud Poll has no options.",
  PollOrderMismatch: () => "List each of this Presentation's Polls exactly once.",
  EntryLength: ({ max }) => `An entry must be 1 to ${max} characters.`,
  NotWordCloud: () => "Only Word Cloud entries can be hidden."
})

export const invalidResponseText = InvalidResponseReason.match({
  WrongResponseKind: ({ pollKind }) => wrongResponseKindText[pollKind],
  UnknownOption: () => "That isn't one of this Poll's options.",
  EntryLength: ({ max }) => `An entry must be 1 to ${max} characters.`
})

/** What a Poll of each kind takes, for a Response of the other kind. */
const wrongResponseKindText: Record<PollKind, string> = {
  multipleChoice: "That isn't one of this Poll's options.",
  wordCloud: "This Poll takes a typed entry, not an option."
}

/** For a failure that carries nothing a person could act on. */
export const SOMETHING_WENT_WRONG = "Something went wrong. Please try again."

/** Why the Participant's answer didn't count, as the Participant View shows it. */
export const respondFailureText = Match.typeTags<RespondError, string>()({
  PollNotFound: ({ message }) => message,
  PollNotActive: ({ message }) => message,
  ParticipantRemoved: ({ message }) => message,
  InvalidResponse: ({ reason }) => invalidResponseText(reason),
  Unauthorized: () => "You're no longer joined. Scan the QR code on the screen again.",
  ResponseNotDelivered: ({ cause }) => (cause instanceof Error ? cause.message : SOMETHING_WENT_WRONG)
})
