import { Schema } from "effect"
import { ParticipantSnapshot } from "./Participant.ts"
import { PresentationId, ResultsSnapshot } from "./Polling.ts"

export const PresenterSnapshot = Schema.Struct({
  presentationId: PresentationId,
  joinCode: Schema.String,
  activePoll: Schema.NullOr(ResultsSnapshot),
  revision: Schema.Int
})
export type PresenterSnapshot = typeof PresenterSnapshot.Type

const liveTrace = { traceparent: Schema.optional(Schema.String) }

export const ParticipantLiveMessage = Schema.TaggedStruct(
  "ParticipantSnapshot",
  {
    snapshot: ParticipantSnapshot,
    ...liveTrace
  }
)
export type ParticipantLiveMessage = typeof ParticipantLiveMessage.Type

export const ResultsLiveMessage = Schema.TaggedStruct("ResultsSnapshot", {
  snapshot: ResultsSnapshot,
  ...liveTrace
})
export type ResultsLiveMessage = typeof ResultsLiveMessage.Type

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
 * Proxies and the runtime close a quiet connection, so an idle live stream
 * sends an SSE comment this often.
 */
export const LIVE_KEEP_ALIVE = "25 seconds"

export const LIVE_POLLS_PREFIX = "/api/live/polls"

export const OTLP_PROXY_PREFIX = "/api/otlp"

/**
 * Always 200, so a browser polling it while the local stack is down or off
 * logs no failed requests.
 */
export const OTLP_PROXY_STATUS_PATH = `${OTLP_PROXY_PREFIX}/status`
