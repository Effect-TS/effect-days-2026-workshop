/**
 * Live updates over WebSockets (ADR 0003). Each page opens one socket for its
 * role, tagged so the Durable Object finds it again after hibernation:
 *
 * - a Participant: `participant` and `participant:<id>`
 * - a Poll's results view (Dashboard results page, Embed): `poll:<id>`
 * - a Presentation's Presenter View: `presentation:<id>`
 *
 * A socket gets its role's full snapshot on connect, then again after each
 * relevant change. Changes are batched over `BATCH_WINDOW`, so each socket
 * gets at most a few messages per second. Participant sockets only hear about
 * the Active Poll and their own Response.
 */
import {
  LiveMessageJson,
  type LiveMessage,
  ParticipantId,
  PollId,
  PresentationId,
  type ResultsSnapshot
} from "@workshop/domain"
import { Duration, Effect, Layer, Option, Ref, Schema, Stream } from "effect"
import { HttpRouter, type HttpServerRequest, HttpServerResponse } from "effect/http"
import { FacilitatorIdentity } from "./FacilitatorIdentity.ts"
import { LiveSockets } from "./LiveSockets.ts"
import { ParticipantIdentity } from "./ParticipantIdentity.ts"
import { type WorkshopChange, WorkshopRoom } from "./WorkshopRoom.ts"

/** How long changes are collected before one round of snapshots goes out. */
export const BATCH_WINDOW = Duration.millis(250)

/** The live WebSocket endpoints and the broadcaster that pushes snapshots after changes. */
export const LiveUpdatesLayer = Layer.mergeAll(
  HttpRouter.use(
    Effect.fnUntraced(function* (router) {
      const room = yield* WorkshopRoom
      const sockets = yield* LiveSockets
      const participants = yield* ParticipantIdentity
      const facilitators = yield* FacilitatorIdentity

      yield* router.add("GET", "/api/live/participant", (request) =>
        upgradeOnly(
          request,
          Effect.gen(function* () {
            const participantId = yield* participants.identify(request)
            if (Option.isNone(participantId)) {
              return HttpServerResponse.text("Join first.", { status: 401 })
            }
            const snapshot = yield* room.getParticipantSnapshot(participantId.value)
            return yield* sockets.accept(
              participantTags(participantId.value),
              encode({ _tag: "ParticipantSnapshot", snapshot })
            )
          })
        )
      )

      yield* router.add("GET", "/api/live/polls/:pollId", (request) =>
        upgradeOnly(
          request,
          Effect.gen(function* () {
            const pollId = yield* routeId("pollId", PollId)
            if (Option.isNone(pollId)) {
              return HttpServerResponse.text("No such Poll.", { status: 404 })
            }
            return yield* room.getResults(pollId.value).pipe(
              Effect.flatMap((snapshot) =>
                sockets.accept([pollTag(pollId.value)], encode({ _tag: "ResultsSnapshot", snapshot }))
              ),
              Effect.catchTag("PollNotFound", () =>
                Effect.succeed(HttpServerResponse.text("No such Poll.", { status: 404 }))
              )
            )
          })
        )
      )

      yield* router.add("GET", "/api/live/presentations/:presentationId", (request) =>
        upgradeOnly(
          request,
          Effect.gen(function* () {
            const facilitator = yield* facilitators.identify(request)
            if (Option.isNone(facilitator)) {
              return HttpServerResponse.text("Facilitators only.", { status: 401 })
            }
            const presentationId = yield* routeId("presentationId", PresentationId)
            if (Option.isNone(presentationId)) {
              return HttpServerResponse.text("No such Presentation.", { status: 404 })
            }
            return yield* room.getPresenterSnapshot(presentationId.value).pipe(
              Effect.flatMap((snapshot) =>
                sockets.accept([presentationTag(presentationId.value)], encode({ _tag: "PresenterSnapshot", snapshot }))
              ),
              Effect.catchTag("PresentationNotFound", () =>
                Effect.succeed(HttpServerResponse.text("No such Presentation.", { status: 404 }))
              )
            )
          })
        )
      )
    })
  ),
  Layer.effectDiscard(
    Effect.gen(function* () {
      const room = yield* WorkshopRoom
      const sockets = yield* LiveSockets
      const scope = yield* Effect.scope
      const pending = yield* Ref.make<Pending | undefined>(undefined)

      const sendTo = (tag: string, message: string) =>
        Effect.flatMap(sockets.withTag(tag), (found) => Effect.forEach(found, (socket) => socket.send(message)))

      const sendParticipantSnapshot = (participantId: ParticipantId) =>
        Effect.flatMap(room.getParticipantSnapshot(participantId), (snapshot) =>
          sendTo(participantTag(participantId), encode({ _tag: "ParticipantSnapshot", snapshot }))
        )

      const flush = Effect.gen(function* () {
        const batch = yield* Ref.getAndSet(pending, undefined)
        if (batch === undefined) return
        const participantIds = new Set(batch.participants)
        if (batch.allParticipants) {
          for (const socket of yield* sockets.withTag(PARTICIPANT_TAG)) {
            const participantId = participantIdOf(socket.tags)
            if (participantId !== undefined) participantIds.add(participantId)
          }
        }
        yield* Effect.forEach(participantIds, sendParticipantSnapshot, { discard: true })
        yield* Effect.forEach(
          batch.polls,
          (pollId) =>
            room.getResults(pollId).pipe(
              Effect.flatMap((snapshot: ResultsSnapshot) =>
                sendTo(pollTag(pollId), encode({ _tag: "ResultsSnapshot", snapshot }))
              ),
              Effect.ignore
            ),
          { discard: true }
        )
        yield* Effect.forEach(
          batch.presentations,
          (presentationId) =>
            room.getPresenterSnapshot(presentationId).pipe(
              Effect.flatMap((snapshot) =>
                sendTo(presentationTag(presentationId), encode({ _tag: "PresenterSnapshot", snapshot }))
              ),
              Effect.ignore
            ),
          { discard: true }
        )
      }).pipe(Effect.withSpan("LiveUpdates.flush"))

      const record = Effect.fnUntraced(function* (change: WorkshopChange) {
        const scheduled = yield* Ref.modify(pending, (current) => {
          const next = current ?? emptyPending()
          addChange(next, change)
          return [current !== undefined, next] as const
        })
        if (!scheduled) {
          yield* Effect.sleep(BATCH_WINDOW).pipe(Effect.andThen(flush), Effect.forkIn(scope))
        }
      })

      yield* room.changes.pipe(Stream.runForEach(record), Effect.forkIn(scope))
    })
  )
)

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const PARTICIPANT_TAG = "participant"
const PARTICIPANT_TAG_PREFIX = "participant:"

const participantTag = (participantId: ParticipantId) => `${PARTICIPANT_TAG_PREFIX}${participantId}`
const participantTags = (participantId: ParticipantId) => [PARTICIPANT_TAG, participantTag(participantId)]
const pollTag = (pollId: PollId) => `poll:${pollId}`
const presentationTag = (presentationId: PresentationId) => `presentation:${presentationId}`

function participantIdOf(tags: ReadonlyArray<string>): ParticipantId | undefined {
  const found = tags.find((tag) => tag.startsWith(PARTICIPANT_TAG_PREFIX))
  return found === undefined ? undefined : ParticipantId.make(found.slice(PARTICIPANT_TAG_PREFIX.length))
}

interface Pending {
  allParticipants: boolean
  readonly participants: Set<ParticipantId>
  readonly polls: Set<PollId>
  readonly presentations: Set<PresentationId>
}

function emptyPending(): Pending {
  return { allParticipants: false, participants: new Set(), polls: new Set(), presentations: new Set() }
}

function addChange(pending: Pending, change: WorkshopChange): void {
  switch (change._tag) {
    case "ActivePollChanged":
      pending.allParticipants = true
      for (const poll of change.polls) {
        pending.polls.add(poll.pollId)
        pending.presentations.add(poll.presentationId)
      }
      return
    case "PollChanged":
      pending.allParticipants ||= change.wasActive
      pending.polls.add(change.poll.pollId)
      pending.presentations.add(change.poll.presentationId)
      return
    case "ResponseChanged":
      pending.participants.add(change.participantId)
      pending.polls.add(change.poll.pollId)
      pending.presentations.add(change.poll.presentationId)
      return
  }
}

const encode = (message: LiveMessage) => Schema.encodeSync(LiveMessageJson)(message)

/** Plain HTTP requests to a live endpoint get `426 Upgrade Required`. */
function upgradeOnly<E, R>(
  request: HttpServerRequest.HttpServerRequest,
  effect: Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>
) {
  return request.headers["upgrade"]?.toLowerCase() === "websocket"
    ? effect
    : Effect.succeed(HttpServerResponse.text("Open this as a WebSocket.", { status: 426 }))
}

/** A branded integer id from the route's path params, or none if it isn't one. */
function routeId<S extends Schema.Decoder<number>>(name: string, schema: S) {
  return Effect.map(HttpRouter.params, (params) => Schema.decodeOption(schema)(Number(params[name])))
}
