/**
 * Embed Keys and the Embed control protocol (ADR 0005).
 *
 * A Facilitator creates an Embed Key on the Dashboard. Its plain secret is
 * shown once; the server keeps only a hash. An Embed sends the secret as a
 * bearer token to activate or close its Poll, and nothing else.
 */
import { Schema } from "effect"
import { HttpApiError, HttpApiMiddleware } from "effect/http-api"
import type { PollId } from "./Polling.ts"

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

export class EmbedKeyNotFound extends Schema.TaggedError<EmbedKeyNotFound, { readonly brand: unique symbol }>()(
  "EmbedKeyNotFound",
  { message: Schema.String },
  { httpApiStatus: 404 }
) {}

/** Fails with `Unauthorized` unless the request carries a valid Embed Key as a bearer token. */
export class EmbedKeyAuthorization extends HttpApiMiddleware.Service<EmbedKeyAuthorization>()(
  "workshop/EmbedKeyAuthorization",
  { error: HttpApiError.Unauthorized }
) {}

/**
 * The `<LivePoll>` Slidev component (`apps/workshop/slidev/LivePoll.vue`) for
 * a Poll, ready to paste into a slide. `appUrl` is the app's origin.
 */
export const livePollSnippet = (appUrl: string, pollId: PollId) => `<LivePoll app="${appUrl}" :poll="${pollId}" />`

/**
 * Messages a parent window (the Slidev `<LivePoll>` component) posts to the
 * Embed iframe. The Embed answers each with an `EmbedControlResult`.
 */
export const EmbedControlMessage = Schema.Struct({
  type: Schema.Literals(["workshop:activate", "workshop:close"]),
  embedKey: Schema.String
})
export type EmbedControlMessage = typeof EmbedControlMessage.Type

/** What the Embed posts back to its parent after an `EmbedControlMessage`. */
export const EmbedControlResult = Schema.Struct({
  type: Schema.Literal("workshop:result"),
  request: Schema.Literals(["workshop:activate", "workshop:close"]),
  ok: Schema.Boolean,
  error: Schema.optional(Schema.String)
})
export type EmbedControlResult = typeof EmbedControlResult.Type
