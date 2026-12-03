/**
 * Embed Keys (ADR 0005).
 *
 * A Facilitator creates an Embed Key on the Dashboard. Its plain secret is
 * shown once; the server keeps only a hash. A Slidev deck sends the secret as
 * a bearer token to list the Presentations, read the Join Code, and activate
 * or close a Poll, and nothing else.
 */
import { Schema } from "effect"
import { HttpApiError, HttpApiMiddleware } from "effect/http-api"

export const EmbedKeyId = Schema.Int.pipe(Schema.brand("EmbedKeyId"))
export type EmbedKeyId = typeof EmbedKeyId.Type

/** An Embed Key as the Dashboard lists it. Times are epoch milliseconds. */
export const EmbedKey = Schema.Struct({
  id: EmbedKeyId,
  createdAt: Schema.Int,
  expiresAt: Schema.Int,
  revokedAt: Schema.NullOr(Schema.Int)
})
export type EmbedKey = typeof EmbedKey.Type

/** A new Embed Key and its plain secret, which the server returns only this once. */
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

/** Path prefix of the Embed control endpoints, which answer cross-origin requests (as does `LIVE_POLLS_PREFIX`). */
export const EMBED_API_PREFIX = "/api/embed"

/** Fails with `Unauthorized` unless the request carries a valid Embed Key as a bearer token. */
export class EmbedKeyAuthorization
  extends HttpApiMiddleware.Service<EmbedKeyAuthorization>()(
    "workshop/EmbedKeyAuthorization",
    { error: HttpApiError.Unauthorized }
  )
{}

/** The Workshop's current Join Code, returned to a deck carrying a valid Embed Key. */
export const EmbedJoinInfo = Schema.Struct({
  joinCode: Schema.String
})
export type EmbedJoinInfo = typeof EmbedJoinInfo.Type
