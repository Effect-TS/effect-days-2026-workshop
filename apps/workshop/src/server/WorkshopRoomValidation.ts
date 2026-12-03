/**
 * Checks and normalises what Facilitators and Participants send the Workshop
 * room service: titles, questions, options and Responses. Pure; the room
 * service calls these before writing.
 */
import {
  InvalidJoinCode,
  InvalidPoll,
  InvalidPollReason,
  InvalidPresentation,
  InvalidResponse,
  InvalidResponseReason,
  MAX_ENTRY_LENGTH,
  MAX_POLL_OPTIONS,
  MIN_POLL_OPTIONS,
  type Poll,
  type PollKind,
  type PollOptionId,
  type ResponseInput
} from "@workshop/domain"
import { Array, Data, Effect } from "effect"

export const MAX_TITLE_LENGTH = 100
export const MAX_QUESTION_LENGTH = 200
export const MAX_OPTION_LABEL_LENGTH = 60
export const MAX_JOIN_CODE_LENGTH = 64

/** A valid Response: the chosen option of a Multiple Choice Poll, or a Word Cloud entry, normalised. */
export type ValidResponse = Data.TaggedEnum<{
  Choice: { readonly optionId: PollOptionId }
  Entry: { readonly text: string }
}>
export const ValidResponse = Data.taggedEnum<ValidResponse>()

/** A new Join Code: 1 to {@link MAX_JOIN_CODE_LENGTH} characters with no spaces, since it goes in the join URL. */
export function validateJoinCode(
  input: string
): Effect.Effect<string, InvalidJoinCode> {
  const joinCode = input.trim()
  if (
    joinCode.length === 0 || joinCode.length > MAX_JOIN_CODE_LENGTH ||
    /\s/.test(joinCode)
  ) {
    return Effect.fail(
      new InvalidJoinCode({
        message:
          `A Join Code must be 1 to ${MAX_JOIN_CODE_LENGTH} characters, with no spaces.`
      })
    )
  }

  return Effect.succeed(joinCode)
}

export function validateTitle(
  input: string
): Effect.Effect<string, InvalidPresentation> {
  const title = input.trim()
  if (title.length === 0 || title.length > MAX_TITLE_LENGTH) {
    return Effect.fail(
      new InvalidPresentation({
        message:
          `A Presentation title must be 1 to ${MAX_TITLE_LENGTH} characters.`
      })
    )
  }

  return Effect.succeed(title)
}

export function validateQuestion(
  input: string
): Effect.Effect<string, InvalidPoll> {
  const question = input.trim()
  if (question.length === 0 || question.length > MAX_QUESTION_LENGTH) {
    return Effect.fail(
      new InvalidPoll({
        reason: InvalidPollReason.cases.QuestionLength.make({
          max: MAX_QUESTION_LENGTH
        })
      })
    )
  }

  return Effect.succeed(question)
}

/** A Multiple Choice Poll needs 2 to 10 option labels; a Word Cloud Poll has none. */
export function validatePoll(
  kind: PollKind,
  input: { readonly question: string; readonly options: ReadonlyArray<string> }
): Effect.Effect<
  { readonly question: string; readonly labels: ReadonlyArray<string> },
  InvalidPoll
> {
  return validateQuestion(input.question).pipe(
    Effect.flatMap((question) => {
      const labels = Array.map(input.options, (label) => label.trim())

      if (kind === "wordCloud") {
        return Array.match(labels, {
          onEmpty: () => Effect.succeed({ question, labels }),
          onNonEmpty: () =>
            Effect.fail(
              new InvalidPoll({
                reason: InvalidPollReason.cases.WordCloudHasOptions.make({})
              })
            )
        })
      }

      if (
        labels.length < MIN_POLL_OPTIONS || labels.length > MAX_POLL_OPTIONS
      ) {
        return Effect.fail(
          new InvalidPoll({
            reason: InvalidPollReason.cases.OptionCount.make({
              min: MIN_POLL_OPTIONS,
              max: MAX_POLL_OPTIONS
            })
          })
        )
      }

      if (
        labels.some((label) =>
          label.length === 0 || label.length > MAX_OPTION_LABEL_LENGTH
        )
      ) {
        return Effect.fail(
          new InvalidPoll({
            reason: InvalidPollReason.cases.OptionLabelLength.make({
              max: MAX_OPTION_LABEL_LENGTH
            })
          })
        )
      }

      return Effect.succeed({ question, labels })
    })
  )
}

/** Checks a Response fits the Poll's kind; a Word Cloud entry comes back normalised. */
export function validateResponse(
  poll: Poll,
  response: ResponseInput
): Effect.Effect<ValidResponse, InvalidResponse> {
  if (poll.kind === "multipleChoice") {
    if (!("optionId" in response)) {
      return Effect.fail(
        new InvalidResponse({
          reason: InvalidResponseReason.cases.WrongResponseKind.make({
            pollKind: poll.kind
          })
        })
      )
    }

    if (!poll.options.some((option) => option.id === response.optionId)) {
      return Effect.fail(
        new InvalidResponse({
          reason: InvalidResponseReason.cases.UnknownOption.make({})
        })
      )
    }

    return Effect.succeed(ValidResponse.Choice({ optionId: response.optionId }))
  }

  if (!("text" in response)) {
    return Effect.fail(
      new InvalidResponse({
        reason: InvalidResponseReason.cases.WrongResponseKind.make({
          pollKind: poll.kind
        })
      })
    )
  }

  return normaliseEntry(response.text).pipe(
    Effect.map((text) => ValidResponse.Entry({ text }))
  )
}

/** Trims, collapses inner whitespace and lowercases a Word Cloud entry, which must then be 1 to 40 characters. */
export function normaliseEntry(
  input: string
): Effect.Effect<string, InvalidResponse> {
  const text = input.trim().replace(/\s+/g, " ").toLowerCase()
  if (text.length === 0 || text.length > MAX_ENTRY_LENGTH) {
    return Effect.fail(
      new InvalidResponse({
        reason: InvalidResponseReason.cases.EntryLength.make({
          max: MAX_ENTRY_LENGTH
        })
      })
    )
  }

  return Effect.succeed(text)
}
