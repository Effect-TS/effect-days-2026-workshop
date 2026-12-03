/**
 * What the browser records on its spans. Attribute keys match the server's,
 * so one query in the trace backend finds both sides of a request.
 *
 * Never record the Join Code, cookie values, Embed Key secrets or Word Cloud
 * text (record its length instead). Failures are recorded by `_tag` only,
 * because error messages can quote what the user typed.
 */
import { Effect, Predicate } from "effect"
import { UrlParams } from "effect/http"

/** Span attribute keys shared with the server. */
export const Attr = {
  presentationId: "workshop.presentation.id",
  pollId: "workshop.poll.id",
  pollKind: "workshop.poll.kind",
  revision: "workshop.revision",
  outcome: "workshop.outcome",
  liveRole: "workshop.live.role",
  participantId: "workshop.participant.id",
  /** The length of Word Cloud text, recorded instead of the text. */
  entryLength: "workshop.entry.length"
} as const

/**
 * Query parameters whose values client spans record as `REDACTED` in
 * `url.full` and `url.query`: Effect's defaults and the Join Code's `code`
 * (`/join?code=…`). No API request carries the Join Code in its URL today
 * (joining posts it in the body); this keeps a future one from exporting it.
 */
export function redactedUrlParams(): ReadonlyArray<string | RegExp> {
  return [...UrlParams.CurrentRedactedNames.defaultValue(), "code"]
}

/** `workshop.outcome` for a failure: its `_tag`, or "failure" for an untagged error. */
export function failureTag(error: unknown): string {
  return Predicate.hasProperty(error, "_tag") && Predicate.isString(error._tag)
    ? error._tag
    : "failure"
}

/**
 * Records the outcome on the current span as `workshop.outcome`: "ok", or the
 * failure's `_tag`. Use before the failure is turned into a value.
 */
export const withOutcome = <A, E, R>(
  effect: Effect.Effect<A, E, R>
): Effect.Effect<A, E, R> =>
  effect.pipe(
    Effect.tap(() => Effect.annotateCurrentSpan(Attr.outcome, "ok")),
    Effect.tapError((error) =>
      Effect.annotateCurrentSpan(Attr.outcome, failureTag(error))
    )
  )

/** Adds `attributes` to the current span (a Command's run span, inside its handler) before running `effect`. */
export const annotated =
  (attributes: globalThis.Record<string, unknown>) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.andThen(Effect.annotateCurrentSpan(attributes), effect)
