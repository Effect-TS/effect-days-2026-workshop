import { Command } from "@effect/ui"
import { PresentationId } from "@workshop/domain"
import { Effect, Schema } from "effect"
import { makeApiClient } from "./ApiClient.ts"
import { GetPresentations } from "./Queries.ts"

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
          .pipe(toActionResult)
    })
  )
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** Turns a call's outcome into an `ActionResult`, keeping the server's error message for display. */
function toActionResult<A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<ActionResult, never, R> {
  return Effect.match(effect, {
    onSuccess: (): ActionResult => ({ ok: true }),
    onFailure: (error): ActionResult => ({ ok: false, error: errorMessage(error) })
  })
}

function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
    return error.message
  }
  return "Something went wrong. Please try again."
}
