/**
 * What the live endpoints stream as Server-Sent Events: the full snapshot for
 * the stream's role, the same one the HTTP endpoints return. Clients keep the
 * snapshot with the highest `revision` and ignore older ones.
 */
import { Schema } from "effect"
import { ParticipantSnapshot } from "./Participant.ts"
import { PresentationId, ResultsSnapshot } from "./Polling.ts"

/**
 * What a Presentation's Presenter View shows: the Join Code for its join
 * screen, and the Active Poll's results if the Active Poll is in this
 * Presentation. Only Facilitators see it.
 */
export const PresenterSnapshot = Schema.Struct({
  presentationId: PresentationId,
  joinCode: Schema.String,
  activePoll: Schema.NullOr(ResultsSnapshot),
  revision: Schema.Int
})
export type PresenterSnapshot = typeof PresenterSnapshot.Type

/**
 * Every message may carry the W3C `traceparent` of the server span that sent
 * it, so a client can link the spans it creates on receipt to that trace.
 * Telemetry only: absent whenever the server is not tracing.
 */
const liveTrace = { traceparent: Schema.optional(Schema.String) }

/** A Participant's live message: the Active Poll and their own Response. */
export const ParticipantLiveMessage = Schema.TaggedStruct(
  "ParticipantSnapshot",
  {
    snapshot: ParticipantSnapshot,
    ...liveTrace
  }
)
export type ParticipantLiveMessage = typeof ParticipantLiveMessage.Type

/** A Poll results view's live message (Dashboard results page, a Slidev deck's `<LivePoll>`). */
export const ResultsLiveMessage = Schema.TaggedStruct("ResultsSnapshot", {
  snapshot: ResultsSnapshot,
  ...liveTrace
})
export type ResultsLiveMessage = typeof ResultsLiveMessage.Type

/** A Presenter View's live message. */
export const PresenterLiveMessage = Schema.TaggedStruct("PresenterSnapshot", {
  snapshot: PresenterSnapshot,
  ...liveTrace
})
export type PresenterLiveMessage = typeof PresenterLiveMessage.Type

export const LiveMessage = Schema.Union([
  ParticipantLiveMessage,
  ResultsLiveMessage,
  PresenterLiveMessage
])
export type LiveMessage = typeof LiveMessage.Type

/**
 * How often an idle live stream sends an SSE comment, so proxies and the
 * runtime don't close a quiet connection.
 */
export const LIVE_KEEP_ALIVE = "25 seconds"

/**
 * Path prefix of a Poll's public live results stream (`LiveApi` `poll`). It
 * answers CORS requests from any origin, so a Slidev deck can follow it.
 */
export const LIVE_POLLS_PREFIX = "/api/live/polls"

/** Where browsers post their OTLP telemetry: `<prefix>/v1/{traces,logs,metrics}`, proxied by the Worker. */
export const OTLP_PROXY_PREFIX = "/api/otlp"

/**
 * `GET` answers `{ "accepting": boolean }`: whether the proxy has a collector
 * and it takes an export now. Always 200, so a browser polling it while the
 * local stack is down or off logs no failed requests.
 */
export const OTLP_PROXY_STATUS_PATH = `${OTLP_PROXY_PREFIX}/status`
