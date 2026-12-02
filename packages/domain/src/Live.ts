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

export const LiveMessage = Schema.Union([
  Schema.TaggedStruct("ParticipantSnapshot", { snapshot: ParticipantSnapshot }),
  Schema.TaggedStruct("ResultsSnapshot", { snapshot: ResultsSnapshot }),
  Schema.TaggedStruct("PresenterSnapshot", { snapshot: PresenterSnapshot })
])
export type LiveMessage = typeof LiveMessage.Type

/** Encodes and decodes a `LiveMessage` as the JSON text sent over the socket. */
export const LiveMessageJson = Schema.fromJsonString(LiveMessage)

/** Paths of the live WebSocket endpoints, one per role. */
export const LivePaths = {
  participant: "/api/live/participant",
  poll: (pollId: PollId) => `/api/live/polls/${pollId}`,
  presentation: (presentationId: PresentationId) => `/api/live/presentations/${presentationId}`
} as const

/** Clients send this text and the Durable Object answers `LIVE_PONG` without waking up. */
export const LIVE_PING = "ping"
export const LIVE_PONG = "pong"
