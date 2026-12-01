/**
 * Embed Keys and the Embed control protocol (ADR 0005).
 *
 * A Facilitator creates an Embed Key on the Dashboard. Its plain secret is
 * shown once; the server keeps only a hash. An Embed sends the secret as a
 * bearer token to activate or close its Poll, and nothing else.
 */
import { Schema } from "effect"
import { HttpApiError, HttpApiMiddleware } from "effect/http-api"
import { PollId } from "./Polling.ts"

export const EmbedKeyId = Schema.Int.pipe(Schema.brand("EmbedKeyId"))
export type EmbedKeyId = typeof EmbedKeyId.Type

/** An Embed Key as the Dashboard lists it. Times are epoch milliseconds. */
export class EmbedKey extends Schema.Class<EmbedKey>("EmbedKey")({
  id: EmbedKeyId,
  createdAt: Schema.Int,
  expiresAt: Schema.Int,
  revokedAt: Schema.NullOr(Schema.Int)
}) {}

/** A new Embed Key and its plain secret, which the server returns only this once. */
export class CreatedEmbedKey extends Schema.Class<CreatedEmbedKey>("CreatedEmbedKey")({
  embedKey: EmbedKey,
  secret: Schema.String
}) {}

export class EmbedKeyNotFound extends Schema.TaggedError<EmbedKeyNotFound>()(
  "EmbedKeyNotFound",
  { message: Schema.String },
  { httpApiStatus: 404 }
) {}

/** Fails with `Unauthorized` unless the request carries a valid Embed Key as a bearer token. */
export class EmbedKeyAuthorization extends HttpApiMiddleware.Service<EmbedKeyAuthorization>()(
  "workshop/EmbedKeyAuthorization",
  { error: HttpApiError.Unauthorized }
) {}

/** The public Embed page for a Poll. It may be framed by any site. */
export const embedPath = (pollId: PollId) => `/embed/polls/${pollId}`

/**
 * The `<LivePoll>` Slidev component (`apps/workshop/slidev/LivePoll.vue`) for
 * a Poll, ready to paste into a slide. `appUrl` is the app's origin.
 */
export const livePollSnippet = (appUrl: string, pollId: PollId) => `<LivePoll app="${appUrl}" :poll="${pollId}" />`

/** Path prefix of the Embed pages, served with `Content-Security-Policy: frame-ancestors *`. */
export const EMBED_PAGE_PREFIX = "/embed/"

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
