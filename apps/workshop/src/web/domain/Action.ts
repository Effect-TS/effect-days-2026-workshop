/**
 * Where a page's action stands, and why the Workshop didn't do what a person
 * asked, kept as data. The words for a failure are in `actionFailureText`,
 * which every view that shows one calls.
 */
import {
  InvalidPoll,
  InvalidPollReason,
  InvalidResponse,
  InvalidResponseReason
} from "@workshop/domain"
import { Match, Predicate, Schema } from "effect"
import { UiSchema } from "effect/ui"
import { invalidPollText, invalidResponseText } from "./InvalidInputText.ts"

/** Why an action failed: a refused Poll or Response by its reason, any other failure by the message it came with. */
export const ActionFailure = UiSchema.TaggedEnum({
  InvalidPoll: { reason: InvalidPollReason },
  InvalidResponse: { reason: InvalidResponseReason },
  /** Any other refusal or failure, such as a Poll that's gone or a dropped connection. */
  Refused: { message: Schema.String },
  /** A failure that carries nothing a person could act on. */
  Unexplained: {}
})
export type ActionFailure = typeof ActionFailure.Type

/** Where a page's action stands: nothing running, one running, or the last one failed. */
export const Action = UiSchema.TaggedEnum({
  Idle: {},
  Running: {},
  Failed: { failure: ActionFailure }
})
export type Action = typeof Action.Type

/** True while an action runs: the page's controls are disabled. */
export const isRunning = Action.is("Running")

/** The {@link ActionFailure} for a failed API call. */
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

/** The words a person reads for an {@link ActionFailure}. */
export const actionFailureText = ActionFailure.match({
  InvalidPoll: ({ reason }) => invalidPollText(reason),
  InvalidResponse: ({ reason }) => invalidResponseText(reason),
  Refused: ({ message }) => message,
  Unexplained: () => "Something went wrong. Please try again."
})

const hasMessage = (error: unknown): error is { readonly message: string } =>
  Predicate.hasProperty(error, "message") && Predicate.isString(error.message)
