import { Command } from "effect/ui"
import {
  EmbedKeyId,
  InvalidPoll,
  InvalidResponse,
  ParticipantId,
  ParticipantRemoved,
  ParticipantSnapshot,
  PollId,
  PollNotActive,
  PollNotFound,
  PresentationId,
  ResponseInput
} from "@workshop/domain"
import { Effect, Layer, Option, Predicate, Schema } from "effect"
import { HttpApiError } from "effect/http-api"
import { makeApiClient } from "./ApiClient.ts"
import {
  GetEmbedKeys,
  GetParticipants,
  GetPresentations,
  GetPresenter,
  GetResults,
  LiveParticipant,
  LiveResults,
  ParticipantView,
  ParticipantWrites,
  ResultsWrites
} from "./Queries.ts"
import { invalidPollText, invalidResponseText, SOMETHING_WENT_WRONG } from "./InvalidInputText.ts"
import { expectedResponse } from "./ResultsOverlay.ts"
import { annotated, Attr, withOutcome } from "./Spans.ts"

export const ActionResult = Schema.Union([
  Schema.Struct({ ok: Schema.Literal(true) }),
  Schema.Struct({ ok: Schema.Literal(false), error: Schema.String })
])
export type ActionResult = typeof ActionResult.Type

export class CreatePresentation extends Command.Service<CreatePresentation>()("workshop/CreatePresentation", {
  args: { title: Schema.String },
  success: ActionResult,
  invalidates: () => [GetPresentations]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return ({ title }) => client.facilitator.createPresentation({ payload: { title } }).pipe(toActionResult)
    })
  )
}

export class AddMultipleChoicePoll extends Command.Service<AddMultipleChoicePoll>()("workshop/AddMultipleChoicePoll", {
  args: { presentationId: PresentationId, question: Schema.String, options: Schema.Array(Schema.String) },
  success: ActionResult,
  invalidates: () => [GetPresentations]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return ({ presentationId, question, options }) =>
        client.facilitator
          .addMultipleChoicePoll({ params: { presentationId }, payload: { question, options } })
          .pipe(toActionResult, annotated({ [Attr.presentationId]: presentationId, [Attr.pollKind]: "multipleChoice" }))
    })
  )
}

export class AddWordCloudPoll extends Command.Service<AddWordCloudPoll>()("workshop/AddWordCloudPoll", {
  args: { presentationId: PresentationId, question: Schema.String },
  success: ActionResult,
  invalidates: () => [GetPresentations]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return ({ presentationId, question }) =>
        client.facilitator
          .addWordCloudPoll({ params: { presentationId }, payload: { question } })
          .pipe(toActionResult, annotated({ [Attr.presentationId]: presentationId, [Attr.pollKind]: "wordCloud" }))
    })
  )
}

/** Leaves a Word Cloud entry out of its Poll's results. Live results views update over their live streams. */
export class HideEntry extends Command.Service<HideEntry>()("workshop/HideEntry", {
  args: { pollId: PollId, text: Schema.String },
  success: ActionResult,
  invalidates: () => [GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return ({ pollId, text }) =>
        client.facilitator
          .hideEntry({ params: { pollId }, payload: { text } })
          .pipe(toActionResult, annotated({ [Attr.pollId]: pollId, [TEXT_LENGTH]: text.length }))
    })
  )
}

export class ActivatePoll extends Command.Service<ActivatePoll>()("workshop/ActivatePoll", {
  args: { pollId: PollId },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return ({ pollId }) =>
        client.facilitator
          .activatePoll({ params: { pollId } })
          .pipe(toActionResult, annotated({ [Attr.pollId]: pollId }))
    })
  )
}

/**
 * The Presenter View's arrows: activates `to`, the Poll after or before
 * `maybeFrom` (the Poll on screen or last shown, or none when none has been),
 * traced as `web.PresenterPage.navigate`.
 */
export class StepPoll extends Command.Service<StepPoll>()("workshop/StepPoll", {
  args: { direction: Schema.Literals(["next", "previous"]), maybeFrom: Schema.Option(PollId), to: PollId },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return ({ direction, maybeFrom, to }) =>
        client.facilitator.activatePoll({ params: { pollId: to } }).pipe(
          Effect.withSpan("web.PresenterPage.navigate", {
            // No `from`: no Poll had been shown yet.
            attributes: {
              "workshop.presenter.direction": direction,
              ...Option.match(maybeFrom, {
                onNone: () => ({}),
                onSome: (from) => ({ "workshop.presenter.from": from })
              }),
              "workshop.presenter.to": to
            }
          }),
          toActionResult,
          annotated({ [Attr.pollId]: to })
        )
    })
  )
}

export class ClosePoll extends Command.Service<ClosePoll>()("workshop/ClosePoll", {
  args: { pollId: PollId },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return ({ pollId }) =>
        client.facilitator.closePoll({ params: { pollId } }).pipe(toActionResult, annotated({ [Attr.pollId]: pollId }))
    })
  )
}

export class RenamePresentation extends Command.Service<RenamePresentation>()("workshop/RenamePresentation", {
  args: { presentationId: PresentationId, title: Schema.String },
  success: ActionResult,
  invalidates: () => [GetPresentations]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return ({ presentationId, title }) =>
        client.facilitator
          .renamePresentation({ params: { presentationId }, payload: { title } })
          .pipe(toActionResult, annotated({ [Attr.presentationId]: presentationId }))
    })
  )
}

export class DeletePresentation extends Command.Service<DeletePresentation>()("workshop/DeletePresentation", {
  args: { presentationId: PresentationId },
  success: ActionResult,
  invalidates: () => [GetPresentations]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return ({ presentationId }) =>
        client.facilitator
          .deletePresentation({ params: { presentationId } })
          .pipe(toActionResult, annotated({ [Attr.presentationId]: presentationId }))
    })
  )
}

export class ReorderPolls extends Command.Service<ReorderPolls>()("workshop/ReorderPolls", {
  args: { presentationId: PresentationId, pollIds: Schema.Array(PollId) },
  success: ActionResult,
  invalidates: () => [GetPresentations]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return ({ presentationId, pollIds }) =>
        client.facilitator
          .reorderPolls({ params: { presentationId }, payload: { pollIds } })
          .pipe(toActionResult, annotated({ [Attr.presentationId]: presentationId }))
    })
  )
}

export class EditPoll extends Command.Service<EditPoll>()("workshop/EditPoll", {
  args: { pollId: PollId, question: Schema.String, options: Schema.Array(Schema.String) },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return ({ pollId, question, options }) =>
        client.facilitator
          .editPoll({ params: { pollId }, payload: { question, options } })
          .pipe(toActionResult, annotated({ [Attr.pollId]: pollId }))
    })
  )
}

export class DeletePoll extends Command.Service<DeletePoll>()("workshop/DeletePoll", {
  args: { pollId: PollId },
  success: ActionResult,
  invalidates: () => [GetPresentations]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return ({ pollId }) =>
        client.facilitator.deletePoll({ params: { pollId } }).pipe(toActionResult, annotated({ [Attr.pollId]: pollId }))
    })
  )
}

export class ClearResponses extends Command.Service<ClearResponses>()("workshop/ClearResponses", {
  args: { pollId: PollId },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return ({ pollId }) =>
        client.facilitator
          .clearResponses({ params: { pollId } })
          .pipe(toActionResult, annotated({ [Attr.pollId]: pollId }))
    })
  )
}

export class SetHiddenResults extends Command.Service<SetHiddenResults>()("workshop/SetHiddenResults", {
  args: { pollId: PollId, hiddenResults: Schema.Boolean },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return ({ pollId, hiddenResults }) =>
        client.facilitator
          .setHiddenResults({ params: { pollId }, payload: { hiddenResults } })
          .pipe(toActionResult, annotated({ [Attr.pollId]: pollId }))
    })
  )
}

export class RevealResults extends Command.Service<RevealResults>()("workshop/RevealResults", {
  args: { pollId: PollId },
  success: ActionResult,
  invalidates: () => [GetPresentations, GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return ({ pollId }) =>
        client.facilitator
          .revealResults({ params: { pollId } })
          .pipe(toActionResult, annotated({ [Attr.pollId]: pollId }))
    })
  )
}

/**
 * Replaces the Join Code, which signs every Participant out until they join
 * again with the new one. Presenter Views get the new code over their live
 * streams.
 */
export class ChangeJoinCode extends Command.Service<ChangeJoinCode>()("workshop/ChangeJoinCode", {
  args: { joinCode: Schema.String },
  success: ActionResult,
  invalidates: () => [GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      // Never record the Join Code itself.
      return ({ joinCode }) => client.facilitator.changeJoinCode({ payload: { joinCode } }).pipe(toActionResult)
    })
  )
}

/** The Response never got a usable answer: the request failed, or the server's answer couldn't be read. */
export class ResponseNotDelivered extends Schema.TaggedError<ResponseNotDelivered, { readonly brand: unique symbol }>()(
  "ResponseNotDelivered",
  { cause: Schema.Defect() }
) {}

/** Every reason {@link Respond} fails. `InvalidInputText.ts` words each for the Participant. */
export const RespondError = Schema.Union([
  PollNotFound,
  PollNotActive,
  InvalidResponse,
  ParticipantRemoved,
  HttpApiError.Unauthorized,
  ResponseNotDelivered
])
export type RespondError = typeof RespondError.Type

/**
 * Sets the Participant's Response to the Active Poll, failing with a
 * {@link RespondError}. The new Response shows at once: an optimistic patch of
 * {@link LiveParticipant}, dropped if the server refuses it. Runs queue, so
 * quick changes of mind reach the server in the order they were made, and
 * the last one shows. Nothing is invalidated: the live stream brings the
 * server's snapshot, and `ParticipantWrites` covers it until then. The
 * Poll's results count the new Response at once too: `ResultsWrites` lays it
 * over {@link LiveResults} until the server's results count it.
 */
export class Respond extends Command.Service<Respond>()("workshop/Respond", {
  args: { pollId: PollId, response: ResponseInput },
  success: ParticipantSnapshot,
  error: RespondError,
  mode: "queue",
  optimistic: ({ pollId, response }) => [
    LiveParticipant.patch({}, (view) =>
      ParticipantView.is("Joined")(view) && view.snapshot.activePoll?.id === pollId
        ? ParticipantView.Joined({ snapshot: { ...view.snapshot, response: expectedResponse(pollId, response) } })
        : view
    )
  ]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient
      const writes = yield* ParticipantWrites
      const results = yield* ResultsWrites

      return ({ pollId, response }) =>
        client.participant.respond({ params: { pollId }, payload: response }).pipe(
          results.track(pollId, { maybeFrom: writes.serverResponse(), to: expectedResponse(pollId, response) }),
          withOutcome,
          Effect.tap((snapshot) => Effect.sync(() => writes.record(snapshot))),
          Effect.catchTag(["HttpClientError", "SchemaError"], (cause) =>
            Effect.fail(new ResponseNotDelivered({ cause }))
          ),
          annotated(
            "text" in response
              ? { [Attr.pollId]: pollId, [Attr.pollKind]: "wordCloud", [TEXT_LENGTH]: response.text.length }
              : { [Attr.pollId]: pollId, [Attr.pollKind]: "multipleChoice" }
          )
        )
    })
  )
}

/**
 * {@link LiveParticipant}, {@link LiveResults} and {@link Respond}, sharing
 * one {@link ParticipantWrites} and one {@link ResultsWrites}.
 */
export const ParticipantLayer = Layer.mergeAll(LiveParticipant.layer, LiveResults.layer, Respond.layer).pipe(
  Layer.provide([ParticipantWrites.layer, ResultsWrites.layer])
)

/** The plain secret of a new Embed Key, which the server returns only once, or the error. */
export const CreatedEmbedKeyResult = Schema.Union([
  Schema.Struct({ ok: Schema.Literal(true), secret: Schema.String }),
  Schema.Struct({ ok: Schema.Literal(false), error: Schema.String })
])
export type CreatedEmbedKeyResult = typeof CreatedEmbedKeyResult.Type

export class CreateEmbedKey extends Command.Service<CreateEmbedKey>()("workshop/CreateEmbedKey", {
  args: {},
  success: CreatedEmbedKeyResult,
  invalidates: () => [GetEmbedKeys]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return (): Effect.Effect<CreatedEmbedKeyResult> =>
        client.facilitator.createEmbedKey().pipe(
          withOutcome,
          Effect.match({
            onSuccess: (created) => ({ ok: true, secret: created.secret }),
            onFailure: (error) => ({ ok: false, error: errorMessage(error) })
          })
        )
    })
  )
}

export class RevokeEmbedKey extends Command.Service<RevokeEmbedKey>()("workshop/RevokeEmbedKey", {
  args: { embedKeyId: EmbedKeyId },
  success: ActionResult,
  invalidates: () => [GetEmbedKeys]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return ({ embedKeyId }) =>
        client.facilitator
          .revokeEmbedKey({ params: { embedKeyId } })
          .pipe(toActionResult, annotated({ "workshop.embed_key.id": embedKeyId }))
    })
  )
}

/** Deletes a Participant's Responses and refuses any more from them. Results views update over their live streams. */
export class RemoveParticipant extends Command.Service<RemoveParticipant>()("workshop/RemoveParticipant", {
  args: { participantId: ParticipantId },
  success: ActionResult,
  invalidates: () => [GetParticipants, GetPresentations, GetResults, GetPresenter]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient

      return ({ participantId }) =>
        client.facilitator
          .removeParticipant({ params: { participantId } })
          .pipe(toActionResult, annotated({ [Attr.participantId]: participantId }))
    })
  )
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** The length of Word Cloud text, recorded instead of the text. */
const TEXT_LENGTH = "workshop.entry.length"

/**
 * Turns a call's outcome into an `ActionResult`, keeping the server's error
 * message for display. The run's span keeps the failure's `_tag` as
 * `workshop.outcome`.
 */
function toActionResult<A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<ActionResult, never, R> {
  return Effect.match(withOutcome(effect), {
    onSuccess: () => ({ ok: true }),
    onFailure: (error) => ({ ok: false, error: errorMessage(error) })
  })
}

/** The words for a refused call: a refused Poll or Response by its reason, any other error by its message. */
function errorMessage(error: unknown): string {
  if (Schema.is(InvalidPoll)(error)) {
    return invalidPollText(error.reason)
  }

  if (Schema.is(InvalidResponse)(error)) {
    return invalidResponseText(error.reason)
  }

  if (Predicate.hasProperty(error, "message") && Predicate.isString(error.message)) {
    return error.message
  }

  return SOMETHING_WENT_WRONG
}
