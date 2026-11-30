/**
 * Shared domain models and HTTP API definition. Consumed by the server,
 * the browser frontend, and the test harness.
 */
import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiError, HttpApiGroup, HttpApiSchema } from "effect/http-api"

export const MAX_DISPLAY_NAME_LENGTH = 60

export class Workshop extends Schema.Class<Workshop>("Workshop")({
  name: Schema.String
}) {}

export class Participant extends Schema.Class<Participant>("Participant")({
  role: Schema.Literal("participant"),
  id: Schema.String,
  displayName: Schema.String
}) {}

export class Facilitator extends Schema.Class<Facilitator>("Facilitator")({
  role: Schema.Literal("facilitator")
}) {}

/** Whoever is signed in on this device: a Participant or a Facilitator. */
export const Me = Schema.Union([Participant, Facilitator])
export type Me = typeof Me.Type

export class TransferCode extends Schema.Class<TransferCode>("TransferCode")({
  code: Schema.String,
  expiresAt: Schema.Number
}) {}

export class RegistrationStatus extends Schema.Class<RegistrationStatus>("RegistrationStatus")({
  isOpen: Schema.Boolean,
  participantCount: Schema.Number,
  joinCode: Schema.String
}) {}

export class RegistrationClosed extends Schema.TaggedError<RegistrationClosed>()("RegistrationClosed", {
  message: Schema.String
}) {}

export class InvalidJoinCode extends Schema.TaggedError<InvalidJoinCode>()("InvalidJoinCode", {
  message: Schema.String
}) {}

export class InvalidDisplayName extends Schema.TaggedError<InvalidDisplayName>()("InvalidDisplayName", {
  message: Schema.String
}) {}

export class InvalidTransferCode extends Schema.TaggedError<InvalidTransferCode>()("InvalidTransferCode", {
  message: Schema.String
}) {}

export class InvalidFacilitatorSecret extends Schema.TaggedError<InvalidFacilitatorSecret>()(
  "InvalidFacilitatorSecret",
  {
    message: Schema.String
  }
) {}

const RegistrationClosedError = RegistrationClosed.pipe(HttpApiSchema.status(403))
const InvalidJoinCodeError = InvalidJoinCode.pipe(HttpApiSchema.status(403))
const InvalidDisplayNameError = InvalidDisplayName.pipe(HttpApiSchema.status(400))
const InvalidTransferCodeError = InvalidTransferCode.pipe(HttpApiSchema.status(401))
const InvalidFacilitatorSecretError = InvalidFacilitatorSecret.pipe(HttpApiSchema.status(401))

export class WorkshopApi extends HttpApiGroup.make("workshop").add(
  HttpApiEndpoint.get("get", "/api/workshop", { success: Workshop })
) {}

export class AuthApi extends HttpApiGroup.make("auth")
  .add(
    HttpApiEndpoint.post("register", "/api/register", {
      payload: Schema.Struct({
        joinCode: Schema.String,
        displayName: Schema.String
      }),
      success: Participant,
      error: [RegistrationClosedError, InvalidJoinCodeError, InvalidDisplayNameError]
    })
  )
  .add(
    HttpApiEndpoint.post("redeemTransferCode", "/api/transfer", {
      payload: Schema.Struct({
        code: Schema.String
      }),
      success: Participant,
      error: InvalidTransferCodeError
    })
  )
  .add(
    HttpApiEndpoint.post("createTransferCode", "/api/transfer-codes", {
      success: TransferCode,
      error: [HttpApiError.Unauthorized, HttpApiError.Forbidden]
    })
  )
  .add(
    HttpApiEndpoint.post("facilitatorSignIn", "/api/facilitator/sign-in", {
      payload: Schema.Struct({
        secret: Schema.String
      }),
      success: Facilitator,
      error: InvalidFacilitatorSecretError
    })
  )
  .add(
    HttpApiEndpoint.get("me", "/api/me", {
      success: Me,
      error: HttpApiError.Unauthorized
    })
  )
  .add(
    HttpApiEndpoint.patch("updateDisplayName", "/api/me/display-name", {
      payload: Schema.Struct({
        displayName: Schema.String
      }),
      success: Participant,
      error: [HttpApiError.Unauthorized, HttpApiError.Forbidden, InvalidDisplayNameError]
    })
  )
  .add(
    HttpApiEndpoint.post("signOut", "/api/sign-out", {
      success: HttpApiSchema.NoContent
    })
  ) {}

export class RegistrationApi extends HttpApiGroup.make("registration")
  .add(
    HttpApiEndpoint.get("status", "/api/registration", {
      success: RegistrationStatus,
      error: [HttpApiError.Unauthorized, HttpApiError.Forbidden]
    })
  )
  .add(
    HttpApiEndpoint.post("setOpen", "/api/registration", {
      payload: Schema.Struct({
        isOpen: Schema.Boolean
      }),
      success: RegistrationStatus,
      error: [HttpApiError.Unauthorized, HttpApiError.Forbidden]
    })
  ) {}

export class Api extends HttpApi.make("workshop").add(WorkshopApi).add(AuthApi).add(RegistrationApi) {}
