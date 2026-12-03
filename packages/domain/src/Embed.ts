import { Schema } from "effect"
import { HttpApiError, HttpApiMiddleware } from "effect/http-api"

export const EmbedKeyId = Schema.Int.pipe(Schema.brand("EmbedKeyId"))
export type EmbedKeyId = typeof EmbedKeyId.Type

export const EmbedKey = Schema.Struct({
  id: EmbedKeyId,
  createdAt: Schema.Int,
  expiresAt: Schema.Int,
  revokedAt: Schema.NullOr(Schema.Int)
})
export type EmbedKey = typeof EmbedKey.Type

export const CreatedEmbedKey = Schema.Struct({
  embedKey: EmbedKey,
  secret: Schema.String
})
export type CreatedEmbedKey = typeof CreatedEmbedKey.Type

export class EmbedKeyNotFound extends Schema.TaggedError<
  EmbedKeyNotFound,
  { readonly brand: unique symbol }
>()(
  "EmbedKeyNotFound",
  { message: Schema.String },
  { httpApiStatus: 404 }
) {}

export const EMBED_API_PREFIX = "/api/embed"

export class EmbedKeyAuthorization
  extends HttpApiMiddleware.Service<EmbedKeyAuthorization>()(
    "workshop/EmbedKeyAuthorization",
    { error: HttpApiError.Unauthorized }
  )
{}

export const EmbedJoinInfo = Schema.Struct({
  joinCode: Schema.String
})
export type EmbedJoinInfo = typeof EmbedJoinInfo.Type
