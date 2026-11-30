import { Command } from "@effect/ui"
import { Effect, Schema } from "effect"
import { HttpApiClient } from "effect/http-api"
import { Api, TransferCode } from "@workshop/domain"
import { GetMe, GetRegistrationStatus } from "./Queries.ts"

const makeClient = HttpApiClient.make(Api, { baseUrl: location.origin })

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

const extractErrorMessage = (error: unknown): string => {
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
    return error.message
  }
  return "Something went wrong. Please try again."
}

export class Register extends Command.Service<Register>()("workshop/Register", {
  args: { joinCode: Schema.String, displayName: Schema.String },
  success: ActionResult,
  invalidates: () => [GetMe]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeClient
      return ({ joinCode, displayName }) =>
        client.auth.register({ payload: { joinCode, displayName } }).pipe(
          Effect.match({
            onSuccess: (): ActionResult => ({ ok: true }),
            onFailure: (err): ActionResult => ({ ok: false, error: extractErrorMessage(err) })
          })
        )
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
      const client = yield* makeClient
      return ({ code }) =>
        client.auth.redeemTransferCode({ payload: { code } }).pipe(
          Effect.match({
            onSuccess: (): ActionResult => ({ ok: true }),
            onFailure: (err): ActionResult => ({ ok: false, error: extractErrorMessage(err) })
          })
        )
    })
  )
}

export class CreateTransferCode extends Command.Service<CreateTransferCode>()("workshop/CreateTransferCode", {
  args: {},
  success: TransferCodeResult
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* makeClient
      return () =>
        client.auth.createTransferCode().pipe(
          Effect.match({
            onSuccess: (transferCode): TransferCodeResult => ({ ok: true, transferCode }),
            onFailure: (err): TransferCodeResult => ({ ok: false, error: extractErrorMessage(err) })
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
      const client = yield* makeClient
      return ({ secret }) =>
        client.auth.facilitatorSignIn({ payload: { secret } }).pipe(
          Effect.match({
            onSuccess: (): ActionResult => ({ ok: true }),
            onFailure: (err): ActionResult => ({ ok: false, error: extractErrorMessage(err) })
          })
        )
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
      const client = yield* makeClient
      return ({ displayName }) =>
        client.auth.updateDisplayName({ payload: { displayName } }).pipe(
          Effect.match({
            onSuccess: (): ActionResult => ({ ok: true }),
            onFailure: (err): ActionResult => ({ ok: false, error: extractErrorMessage(err) })
          })
        )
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
      const client = yield* makeClient
      return () =>
        client.auth.signOut().pipe(
          Effect.match({
            onSuccess: (): ActionResult => ({ ok: true }),
            onFailure: (err): ActionResult => ({ ok: false, error: extractErrorMessage(err) })
          })
        )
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
      const client = yield* makeClient
      return ({ isOpen }) =>
        client.registration.setOpen({ payload: { isOpen } }).pipe(
          Effect.match({
            onSuccess: (): ActionResult => ({ ok: true }),
            onFailure: (err): ActionResult => ({ ok: false, error: extractErrorMessage(err) })
          })
        )
    })
  )
}
