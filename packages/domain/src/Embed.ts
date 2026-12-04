import { Schema } from "effect"
import { HttpApiError, HttpApiMiddleware } from "effect/http-api"

export const PresenterTokenId = Schema.Int.pipe(
  Schema.brand("PresenterTokenId")
)
export type PresenterTokenId = typeof PresenterTokenId.Type

export const PresenterToken = Schema.Struct({
  id: PresenterTokenId,
  createdAt: Schema.Int,
  expiresAt: Schema.Int,
  revokedAt: Schema.NullOr(Schema.Int)
})
export type PresenterToken = typeof PresenterToken.Type

export const CreatedPresenterToken = Schema.Struct({
  presenterToken: PresenterToken,
  secret: Schema.String
})
export type CreatedPresenterToken = typeof CreatedPresenterToken.Type

export class PresenterTokenNotFound extends Schema.TaggedError<
  PresenterTokenNotFound,
  { readonly brand: unique symbol }
>()(
  "PresenterTokenNotFound",
  { message: Schema.String },
  { httpApiStatus: 404 }
) {}

export const EMBED_API_PREFIX = "/api/embed"

export class PresenterTokenAuthorization
  extends HttpApiMiddleware.Service<PresenterTokenAuthorization>()(
    "workshop/PresenterTokenAuthorization",
    { error: HttpApiError.Unauthorized }
  )
{}

export const EmbedJoinInfo = Schema.Struct({
  joinCode: Schema.String
})
export type EmbedJoinInfo = typeof EmbedJoinInfo.Type
