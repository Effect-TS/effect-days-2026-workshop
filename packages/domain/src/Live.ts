/**
 * What the Workshop Durable Object pushes down a live WebSocket: the full
 * snapshot for the socket's role, the same one the HTTP endpoints return.
 * Clients keep the snapshot with the highest `revision` and ignore older ones.
 */
import { Schema } from "effect"
import { ParticipantSnapshot } from "./Participant.ts"
import { type PollId, PresentationId, ResultsSnapshot } from "./Polling.ts"

/** What a Presentation's Presenter View shows: the Active Poll's results, if the Active Poll is in this Presentation. */
export const PresenterSnapshot = Schema.Struct({
  presentationId: PresentationId,
  activePoll: Schema.NullOr(ResultsSnapshot),
  revision: Schema.Int
})
export type PresenterSnapshot = typeof PresenterSnapshot.Type

/** What the Presenter View loads: the Join Code for its join screen and the current Presenter snapshot. */
export const PresenterView = Schema.Struct({
  joinCode: Schema.String,
  snapshot: PresenterSnapshot
})
export type PresenterView = typeof PresenterView.Type

/**
 * Every message may carry the W3C `traceparent` of the server span that sent
 * it, so a client can link the spans it creates on receipt to that trace.
 * Telemetry only: absent whenever the server is not tracing.
 */
const liveTrace = { traceparent: Schema.optional(Schema.String) }

export const LiveMessage = Schema.Union([
  Schema.TaggedStruct("ParticipantSnapshot", { snapshot: ParticipantSnapshot, ...liveTrace }),
  Schema.TaggedStruct("ResultsSnapshot", { snapshot: ResultsSnapshot, ...liveTrace }),
  Schema.TaggedStruct("PresenterSnapshot", { snapshot: PresenterSnapshot, ...liveTrace })
])
export type LiveMessage = typeof LiveMessage.Type

/** Encodes and decodes a `LiveMessage` as the JSON text sent over the socket. */
export const LiveMessageJson = Schema.fromJsonString(LiveMessage)

/** Route templates of the live WebSocket endpoints, as the server registers them. */
export const LiveRoutes = {
  participant: "/api/live/participant",
  poll: "/api/live/polls/:pollId",
  presentation: "/api/live/presentations/:presentationId"
} as const

/** Paths of the live WebSocket endpoints, one per role. */
export const LivePaths = {
  participant: LiveRoutes.participant,
  poll: (pollId: PollId) => `/api/live/polls/${pollId}`,
  presentation: (presentationId: PresentationId) => `/api/live/presentations/${presentationId}`
} as const

/**
 * The query parameter a live socket may carry the W3C `traceparent` of the
 * client span that opened it in, since a browser can't set headers on a
 * WebSocket upgrade. Telemetry only; a `traceparent` header wins.
 */
export const LIVE_TRACEPARENT_PARAM = "traceparent"

/** Where browsers post their OTLP telemetry: `<prefix>/v1/{traces,logs,metrics}`, proxied by the Worker. */
export const OTLP_PROXY_PREFIX = "/api/otlp"

/**
 * `GET` answers `{ "accepting": boolean }`: whether the proxy has a collector
 * and it takes an export now. Always 200, so a browser polling it while the
 * local stack is down or off logs no failed requests.
 */
export const OTLP_PROXY_STATUS_PATH = `${OTLP_PROXY_PREFIX}/status`

/** Clients send this text and the Durable Object answers `LIVE_PONG` without waking up. */
export const LIVE_PING = "ping"
export const LIVE_PONG = "pong"
