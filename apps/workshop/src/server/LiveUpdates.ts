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
 *
 * The first change of a batch schedules the flush from the request that made
 * it (`WebSockets.background`, the object's `waitUntil`), so the flush runs
 * with that request's telemetry exporters and keeps its event open until it
 * is done. The `LiveUpdates.flush` span starts a trace of its own, linked to
 * the span of every change in the batch.
 */
import { LiveMessageJson, type LiveMessage, LiveRoutes, ParticipantId, PollId, PresentationId } from "@workshop/domain"
import { Cause, Clock, Duration, Effect, Layer, Metric, Option, Ref, Schema, type Tracer } from "effect"
import { Digest } from "effect/crypto"
import { HttpRouter, type HttpServerRequest, HttpServerResponse } from "effect/http"
import * as Auth from "./Auth.ts"
import { FacilitatorIdentity } from "./FacilitatorIdentity.ts"
import { ParticipantIdentity } from "./ParticipantIdentity.ts"
import * as Telemetry from "./Telemetry.ts"
import { type LiveSocket, WebSockets } from "./WebSockets.ts"
import { type WorkshopChange, WorkshopRoom } from "./WorkshopRoom.ts"

/** How long changes are collected before one round of snapshots goes out. */
export const BATCH_WINDOW = Duration.millis(250)

/** The live WebSocket endpoints and the broadcaster that pushes snapshots after changes. */
export const LiveUpdatesLayer = Layer.suspend(() => Layer.mergeAll(LiveEndpointsLayer, BroadcasterLayer))

/** A socket's role, from its tags. */
export const liveRoleOf = (tags: ReadonlyArray<string>): Telemetry.LiveRole | undefined => {
  if (tags.includes(PARTICIPANT_TAG)) return "participant"
  if (tags.some((tag) => tag.startsWith(POLL_TAG_PREFIX))) return "poll"
  if (tags.some((tag) => tag.startsWith(PRESENTATION_TAG_PREFIX))) return "presentation"
  return undefined
}

/** The live WebSocket HTTP endpoints (`/api/live/*`): auth, initial snapshot, and upgrade. */
export const LiveEndpointsLayer = HttpRouter.use(
  Effect.fn(function* (router) {
    const room = yield* WorkshopRoom
    const sockets = yield* WebSockets
    const participants = yield* ParticipantIdentity
    const facilitators = yield* FacilitatorIdentity
    const digest = yield* Digest.Digest

    /** Accepts the socket and sends its first snapshot, carrying this span's `traceparent`. */
    const accept = (role: Telemetry.LiveRole, tags: ReadonlyArray<string>, message: LiveMessage) =>
      Effect.flatMap(Telemetry.currentTraceparent, (traceparent) =>
        sockets.accept(tags, encode(message, traceparent))
      ).pipe(Effect.withSpan("WebSockets.accept", { attributes: { [Telemetry.Attr.liveRole]: role } }))

    yield* router.add("GET", LiveRoutes.participant, (request) =>
      upgradeOnly(
        request,
        "participant",
        Effect.gen(function* () {
          const participantId = yield* Auth.authenticate("participant", participants.identify(request))
          if (Option.isNone(participantId)) {
            return yield* refuse(401, "Join first.")
          }
          return yield* Effect.gen(function* () {
            const snapshot = yield* room.getParticipantSnapshot(participantId.value)
            return yield* accept("participant", participantTags(participantId.value), {
              _tag: "ParticipantSnapshot",
              snapshot
            })
          }).pipe(Telemetry.asActor("participant", { [Telemetry.Attr.participantId]: participantId.value }))
        })
      )
    )

    yield* router.add("GET", LiveRoutes.poll, (request) =>
      upgradeOnly(
        request,
        "poll",
        Effect.gen(function* () {
          const pollId = yield* routeId("pollId", PollId)
          if (Option.isNone(pollId)) {
            return yield* refuse(404, "No such Poll.")
          }
          yield* Effect.annotateCurrentSpan(Telemetry.Attr.pollId, pollId.value)
          return yield* room.getResults(pollId.value).pipe(
            Effect.flatMap((snapshot) =>
              accept("poll", [pollTag(pollId.value)], { _tag: "ResultsSnapshot", snapshot })
            ),
            Effect.catchTag("PollNotFound", () => refuse(404, "No such Poll."))
          )
        })
      )
    )

    yield* router.add("GET", LiveRoutes.presentation, (request) =>
      upgradeOnly(
        request,
        "presentation",
        Effect.gen(function* () {
          const facilitator = yield* Auth.authenticate("facilitator", facilitators.identify(request))
          if (Option.isNone(facilitator)) {
            return yield* refuse(401, "Facilitators only.")
          }
          const facilitatorId = yield* Auth.facilitatorId(facilitator.value.email).pipe(
            Effect.provideService(Digest.Digest, digest)
          )
          return yield* Effect.gen(function* () {
            const presentationId = yield* routeId("presentationId", PresentationId)
            if (Option.isNone(presentationId)) {
              return yield* refuse(404, "No such Presentation.")
            }
            yield* Effect.annotateCurrentSpan(Telemetry.Attr.presentationId, presentationId.value)
            return yield* room.getPresenterSnapshot(presentationId.value).pipe(
              Effect.flatMap((snapshot) =>
                accept("presentation", [presentationTag(presentationId.value)], {
                  _tag: "PresenterSnapshot",
                  snapshot
                })
              ),
              Effect.catchTag("PresentationNotFound", () => refuse(404, "No such Presentation."))
            )
          }).pipe(Telemetry.asActor("facilitator", { [Telemetry.Attr.facilitatorId]: facilitatorId }))
        })
      )
    )
  })
).pipe(Layer.provide(Digest.layerWebCrypto))

export interface BroadcasterDeps<R = never> {
  readonly room: WorkshopRoom["Service"]
  readonly list: (tag?: string) => Effect.Effect<ReadonlyArray<LiveSocket>>
  readonly schedule: (effect: Effect.Effect<void>) => Effect.Effect<void, never, R>
}

/**
 * Builds the 250ms-batched snapshot broadcaster. Used directly by `LiveHub`
 * (backed by Cloudflare hibernatable WebSockets and `state.waitUntil`) and by
 * `BroadcasterLayer` (used in-process by `test/TestApp.ts`).
 */
export const makeBroadcaster = Effect.fnUntraced(function* <R = never>({ room, list, schedule }: BroadcasterDeps<R>) {
  const pending = yield* Ref.make<Pending | undefined>(undefined)

  const flush = Effect.gen(function* () {
    const batch = yield* Ref.getAndSet(pending, undefined)
    if (batch === undefined) return
    yield* broadcast(batch).pipe(
      Effect.withSpan("LiveUpdates.flush", {
        root: true,
        links: batch.links.map((span) => ({ span, attributes: {} })),
        attributes: {
          [Telemetry.Attr.liveBatchChanges]: batch.changes,
          [Telemetry.Attr.liveBatchAllParticipants]: batch.allParticipants
        }
      })
    )
  })

  /** Sends one round of snapshots for `batch`. A failed snapshot is logged and skipped; the rest still go out. */
  const broadcast = Effect.fnUntraced(function* (batch: Pending) {
    const startedAt = yield* Clock.currentTimeMillis
    const traceparent = yield* Telemetry.currentTraceparent
    const stats = emptyStats()

    const sendAll = (role: Telemetry.LiveRole, found: ReadonlyArray<LiveSocket>, message: LiveMessage) => {
      const text = encode(message, traceparent)
      stats.recipients[role] += found.length
      return Effect.forEach(
        found,
        (socket) =>
          socket.send(text).pipe(
            Effect.match({
              onSuccess: () => {
                stats.messages[role]++
              },
              onFailure: () => {
                stats.sendFailures[role]++
              }
            })
          ),
        { discard: true }
      )
    }

    /** Runs one snapshot read and send; an error or defect is logged and counted, never fatal to the batch. */
    const guarded = <E>(what: string, attributes: Record<string, unknown>, effect: Effect.Effect<void, E>) =>
      effect.pipe(
        Effect.catchCause((cause) =>
          Effect.gen(function* () {
            stats.snapshotFailures++
            yield* Effect.logError(`Live ${what} snapshot failed`, Cause.squash(cause)).pipe(
              Effect.annotateLogs(attributes)
            )
          })
        )
      )

    const all = yield* list()
    const participantIds = new Set(batch.participants)
    if (batch.allParticipants) {
      for (const socket of all) {
        const participantId = participantIdOf(socket.tags)
        if (participantId !== undefined) participantIds.add(participantId)
      }
    }
    if (participantIds.size > 0) {
      yield* guarded(
        "participant",
        { [Telemetry.Attr.liveRole]: "participant" },
        Effect.gen(function* () {
          const snapshots = yield* room.getParticipantSnapshots(participantIds)
          for (const [participantId, snapshot] of snapshots) {
            yield* sendAll("participant", yield* list(participantTag(participantId)), {
              _tag: "ParticipantSnapshot",
              snapshot
            })
          }
        })
      )
    }
    for (const pollId of batch.polls) {
      yield* guarded(
        "results",
        { [Telemetry.Attr.pollId]: pollId },
        room.getResults(pollId).pipe(
          Effect.flatMap((snapshot) =>
            Effect.flatMap(list(pollTag(pollId)), (found) =>
              sendAll("poll", found, { _tag: "ResultsSnapshot", snapshot })
            )
          ),
          // The Poll was deleted in this batch: its results views have nothing to show.
          Effect.catchTag("PollNotFound", () => Effect.void)
        )
      )
    }
    for (const presentationId of batch.presentations) {
      yield* guarded(
        "presenter",
        { [Telemetry.Attr.presentationId]: presentationId },
        room.getPresenterSnapshot(presentationId).pipe(
          Effect.flatMap((snapshot) =>
            Effect.flatMap(list(presentationTag(presentationId)), (found) =>
              sendAll("presentation", found, { _tag: "PresenterSnapshot", snapshot })
            )
          ),
          Effect.catchTag("PresentationNotFound", () => Effect.void)
        )
      )
    }

    yield* report(stats, all, (yield* Clock.currentTimeMillis) - startedAt)
  })

  const record = Effect.fnUntraced(function* (change: WorkshopChange) {
    const span = yield* Effect.option(Effect.currentSpan)
    const scheduled = yield* Ref.modify(pending, (current) => {
      const next = current ?? emptyPending()
      addChange(next, change)
      next.changes++
      if (Option.isSome(span)) next.links.push(span.value)
      return [current !== undefined, next] as const
    })
    if (!scheduled) {
      yield* schedule(Effect.sleep(BATCH_WINDOW).pipe(Effect.andThen(flush), Telemetry.detached))
    }
  })

  return { record }
})

const BroadcasterLayer = Layer.effectDiscard(
  Effect.gen(function* () {
    const room = yield* WorkshopRoom
    const sockets = yield* WebSockets
    const broadcaster = yield* makeBroadcaster({
      room,
      list: sockets.list,
      schedule: sockets.background
    })
    yield* room.onChange(broadcaster.record)
  })
)

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const PARTICIPANT_TAG = "participant"
const PARTICIPANT_TAG_PREFIX = "participant:"
const POLL_TAG_PREFIX = "poll:"
const PRESENTATION_TAG_PREFIX = "presentation:"
const ROLES: ReadonlyArray<Telemetry.LiveRole> = ["participant", "poll", "presentation"]

const participantTag = (participantId: ParticipantId) => `${PARTICIPANT_TAG_PREFIX}${participantId}`
const participantTags = (participantId: ParticipantId) => [PARTICIPANT_TAG, participantTag(participantId)]
const pollTag = (pollId: PollId) => `${POLL_TAG_PREFIX}${pollId}`
const presentationTag = (presentationId: PresentationId) => `${PRESENTATION_TAG_PREFIX}${presentationId}`

function participantIdOf(tags: ReadonlyArray<string>): ParticipantId | undefined {
  const found = tags.find((tag) => tag.startsWith(PARTICIPANT_TAG_PREFIX))
  return found === undefined ? undefined : ParticipantId.make(found.slice(PARTICIPANT_TAG_PREFIX.length))
}

interface Pending {
  allParticipants: boolean
  changes: number
  readonly participants: Set<ParticipantId>
  readonly polls: Set<PollId>
  readonly presentations: Set<PresentationId>
  /** The span of each change in the batch, linked from the flush. */
  readonly links: Array<Tracer.Span>
}

function emptyPending(): Pending {
  return {
    allParticipants: false,
    changes: 0,
    participants: new Set(),
    polls: new Set(),
    presentations: new Set(),
    links: []
  }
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

interface Stats {
  readonly recipients: Record<Telemetry.LiveRole, number>
  readonly messages: Record<Telemetry.LiveRole, number>
  readonly sendFailures: Record<Telemetry.LiveRole, number>
  snapshotFailures: number
}

function emptyStats(): Stats {
  return {
    recipients: { participant: 0, poll: 0, presentation: 0 },
    messages: { participant: 0, poll: 0, presentation: 0 },
    sendFailures: { participant: 0, poll: 0, presentation: 0 },
    snapshotFailures: 0
  }
}

/** Puts a flush's counts on its span and in the live metrics. */
const report = Effect.fnUntraced(function* (stats: Stats, sockets: ReadonlyArray<LiveSocket>, durationMillis: number) {
  const sum = (byRole: Record<Telemetry.LiveRole, number>) => ROLES.reduce((total, role) => total + byRole[role], 0)
  const sendFailures = sum(stats.sendFailures)
  yield* Effect.annotateCurrentSpan({
    [Telemetry.Attr.liveBatchRecipientsParticipant]: stats.recipients.participant,
    [Telemetry.Attr.liveBatchRecipientsPoll]: stats.recipients.poll,
    [Telemetry.Attr.liveBatchRecipientsPresentation]: stats.recipients.presentation,
    [Telemetry.Attr.liveBatchMessages]: sum(stats.messages),
    [Telemetry.Attr.liveBatchSendFailures]: sendFailures,
    [Telemetry.Attr.liveBatchSnapshotFailures]: stats.snapshotFailures
  })
  const open = { participant: 0, poll: 0, presentation: 0 }
  for (const socket of sockets) {
    const role = liveRoleOf(socket.tags)
    if (role !== undefined) open[role]++
  }
  for (const role of ROLES) {
    yield* Metric.update(Metric.withAttributes(Telemetry.liveSockets, { role }), open[role])
    if (stats.messages[role] > 0) {
      yield* Telemetry.record(Telemetry.broadcastMessages, stats.messages[role], { role })
    }
    if (stats.sendFailures[role] > 0) {
      yield* Telemetry.record(Telemetry.sendFailures, stats.sendFailures[role], { role })
    }
  }
  yield* Telemetry.record(Telemetry.broadcastDuration, durationMillis)
  if (sendFailures > 0) {
    yield* Effect.logWarning("Some live messages could not be sent").pipe(
      Effect.annotateLogs({
        [Telemetry.Attr.liveBatchSendFailures]: sendFailures,
        [Telemetry.Attr.liveBatchMessages]: sum(stats.messages)
      })
    )
  }
})

/** A message as socket text, with the sending span's `traceparent` when one is exported. */
const encode = (message: LiveMessage, traceparent?: string) =>
  Schema.encodeSync(LiveMessageJson)(traceparent === undefined ? message : { ...message, traceparent })

/** A refused upgrade: a plain response with the status. */
const refuse = (status: number, text: string) => Effect.succeed(HttpServerResponse.text(text, { status }))

/** Plain HTTP requests to a live endpoint get `426 Upgrade Required`; upgrades run in a `LiveUpdates.connect.<role>` span. */
function upgradeOnly<E, R>(
  request: HttpServerRequest.HttpServerRequest,
  role: Telemetry.LiveRole,
  effect: Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>
) {
  return request.headers["upgrade"]?.toLowerCase() === "websocket"
    ? effect.pipe(Effect.withSpan(`LiveUpdates.connect.${role}`, { attributes: { [Telemetry.Attr.liveRole]: role } }))
    : Effect.succeed(HttpServerResponse.text("Open this as a WebSocket.", { status: 426 }))
}

/** A branded integer id from the route's path params, or none if it isn't one. */
function routeId<S extends Schema.Decoder<number>>(name: string, schema: S) {
  return Effect.map(HttpRouter.params, (params) => Schema.decodeOption(schema)(Number(params[name])))
}
