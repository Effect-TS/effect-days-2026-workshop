/**
 * The words a person reads when the Workshop refuses a Poll or a Response:
 * the server sends each reason as data, and the web words it here.
 */
import {
  InvalidPollReason,
  InvalidResponseReason,
  type PollKind
} from "@workshop/domain"

export const invalidPollText = InvalidPollReason.match({
  QuestionLength: ({ max }) => `A question must be 1 to ${max} characters.`,
  OptionCount: ({ min, max }) =>
    `A Multiple Choice Poll needs ${min} to ${max} options.`,
  OptionLabelLength: ({ max }) => `Each option must be 1 to ${max} characters.`,
  WordCloudHasOptions: () => "A Word Cloud Poll has no options.",
  PollOrderMismatch: () =>
    "List each of this Presentation's Polls exactly once.",
  EntryLength: ({ max }) => `An entry must be 1 to ${max} characters.`,
  NotWordCloud: () => "Only Word Cloud entries can be hidden."
})

export const invalidResponseText = InvalidResponseReason.match({
  WrongResponseKind: ({ pollKind }) => wrongResponseKindText[pollKind],
  UnknownOption: () => "That isn't one of this Poll's options.",
  EntryLength: ({ max }) => `An entry must be 1 to ${max} characters.`
})

/** What a Poll of each kind takes, for a Response of the other kind. */
const wrongResponseKindText: globalThis.Record<PollKind, string> = {
  multipleChoice: "That isn't one of this Poll's options.",
  wordCloud: "This Poll takes a typed entry, not an option."
}
