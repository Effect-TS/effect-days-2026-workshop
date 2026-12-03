import {
  InvalidPoll,
  InvalidPollReason,
  InvalidResponse,
  InvalidResponseReason
} from "@workshop/domain"
import { Match, Predicate, Schema } from "effect"
import { UiSchema } from "effect/ui"
import { invalidPollText, invalidResponseText } from "./InvalidInputText.ts"

export const ActionFailure = UiSchema.TaggedEnum({
  InvalidPoll: { reason: InvalidPollReason },
  InvalidResponse: { reason: InvalidResponseReason },
  Refused: { message: Schema.String },
  Unexplained: {}
})
export type ActionFailure = typeof ActionFailure.Type

export const toActionFailure = (error: unknown): ActionFailure =>
  Match.value(error).pipe(
    Match.when(
      Schema.is(InvalidPoll),
      ({ reason }) => ActionFailure.InvalidPoll({ reason })
    ),
    Match.when(
      Schema.is(InvalidResponse),
      ({ reason }) => ActionFailure.InvalidResponse({ reason })
    ),
    Match.when(hasMessage, ({ message }) => ActionFailure.Refused({ message })),
    Match.orElse(() => ActionFailure.Unexplained())
  )

export const actionFailureText = ActionFailure.match({
  InvalidPoll: ({ reason }) => invalidPollText(reason),
  InvalidResponse: ({ reason }) => invalidResponseText(reason),
  Refused: ({ message }) => message,
  Unexplained: () => "Something went wrong. Please try again."
})

const hasMessage = (error: unknown): error is { readonly message: string } =>
  Predicate.hasProperty(error, "message") && Predicate.isString(error.message)
