// Attribute keys match the server's. Never record the Join Code, cookie
// values, Presenter Token secrets or Word Cloud text; record failures by `_tag`
// only, because error messages can quote what the user typed.
import { Effect, Predicate } from "effect"
import { UrlParams } from "effect/http"

export const Attr = {
  presentationId: "workshop.presentation.id",
  pollId: "workshop.poll.id",
  pollKind: "workshop.poll.kind",
  revision: "workshop.revision",
  outcome: "workshop.outcome",
  liveRole: "workshop.live.role",
  participantId: "workshop.participant.id",
  entryLength: "workshop.entry.length",
  timedPollSeconds: "workshop.timed_poll.seconds"
} as const

/**
 * No API request carries the Join Code in its URL today (joining posts it
 * in the body); redacting `code` keeps a future one from exporting it.
 */
export function redactedUrlParams(): ReadonlyArray<string | RegExp> {
  return [...UrlParams.CurrentRedactedNames.defaultValue(), "code"]
}

export function failureTag(error: unknown): string {
  return Predicate.hasProperty(error, "_tag") && Predicate.isString(error._tag)
    ? error._tag
    : "failure"
}

/** Apply before the failure becomes a value, or the outcome reads "ok". */
export const withOutcome = <A, E, R>(
  effect: Effect.Effect<A, E, R>
): Effect.Effect<A, E, R> =>
  effect.pipe(
    Effect.tap(() => Effect.annotateCurrentSpan(Attr.outcome, "ok")),
    Effect.tapError((error) =>
      Effect.annotateCurrentSpan(Attr.outcome, failureTag(error))
    )
  )

export const annotated =
  (attributes: globalThis.Record<string, unknown>) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.andThen(Effect.annotateCurrentSpan(attributes), effect)
