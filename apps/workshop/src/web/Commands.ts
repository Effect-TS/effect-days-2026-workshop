import { Command } from "@effect/ui"
import { Effect, Schema } from "effect"
import { TransferCode } from "@workshop/domain"
import { makeApiClient } from "./ApiClient.ts"
import { GetMe, GetRegistrationStatus } from "./Queries.ts"

export const ActionResult = Schema.Union([
  Schema.Struct({ ok: Schema.Literal(true) }),
  Schema.Struct({ ok: Schema.Literal(false), error: Schema.String })
])
export type ActionResult = typeof ActionResult.Type

export const TransferCodeResult = Schema.Union([
  Schema.Struct({ ok: Schema.Literal(true), transferCode: TransferCode }),
  Schema.Struct({ ok: Schema.Literal(false), error: Schema.String })
])
export type TransferCodeResult = typeof TransferCodeResult.Type

export class Register extends Command.Service<Register>()("workshop/Register", {
  args: { joinCode: Schema.String, displayName: Schema.String },
  success: ActionResult,
  invalidates: () => [GetMe]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient
      return ({ joinCode, displayName }) =>
        client.auth.register({ payload: { joinCode, displayName } }).pipe(toActionResult)
    })
  )
}

export class RedeemTransferCode extends Command.Service<RedeemTransferCode>()("workshop/RedeemTransferCode", {
  args: { code: Schema.String },
  success: ActionResult,
  invalidates: () => [GetMe]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient
      return ({ code }) => client.auth.redeemTransferCode({ payload: { code } }).pipe(toActionResult)
    })
  )
}

export class CreateTransferCode extends Command.Service<CreateTransferCode>()("workshop/CreateTransferCode", {
  args: {},
  success: TransferCodeResult
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient
      return () =>
        client.auth.createTransferCode().pipe(
          Effect.match({
            onSuccess: (transferCode): TransferCodeResult => ({ ok: true, transferCode }),
            onFailure: (error): TransferCodeResult => ({ ok: false, error: errorMessage(error) })
          })
        )
    })
  )
}

export class FacilitatorSignIn extends Command.Service<FacilitatorSignIn>()("workshop/FacilitatorSignIn", {
  args: { secret: Schema.String },
  success: ActionResult,
  invalidates: () => [GetMe, GetRegistrationStatus]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient
      return ({ secret }) => client.auth.facilitatorSignIn({ payload: { secret } }).pipe(toActionResult)
    })
  )
}

export class UpdateDisplayName extends Command.Service<UpdateDisplayName>()("workshop/UpdateDisplayName", {
  args: { displayName: Schema.String },
  success: ActionResult,
  invalidates: () => [GetMe]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient
      return ({ displayName }) => client.auth.updateDisplayName({ payload: { displayName } }).pipe(toActionResult)
    })
  )
}

export class SignOut extends Command.Service<SignOut>()("workshop/SignOut", {
  args: {},
  success: ActionResult,
  invalidates: () => [GetMe, GetRegistrationStatus]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient
      return () => client.auth.signOut().pipe(toActionResult)
    })
  )
}

export class SetRegistrationOpen extends Command.Service<SetRegistrationOpen>()("workshop/SetRegistrationOpen", {
  args: { isOpen: Schema.Boolean },
  success: ActionResult,
  invalidates: () => [GetRegistrationStatus]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeApiClient
      return ({ isOpen }) => client.registration.setOpen({ payload: { isOpen } }).pipe(toActionResult)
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
