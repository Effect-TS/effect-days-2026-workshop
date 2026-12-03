import {
  type JoinCodeChanged,
  type Participant,
  type ParticipantId,
  ParticipantLiveMessage,
  type ParticipantSnapshot,
  type PollId,
  type PollNotFound,
  type PresentationId,
  type PresentationNotFound,
  PresenterLiveMessage,
  type PresenterSnapshot,
  ResultsLiveMessage,
  type ResultsSnapshot
} from "@workshop/domain"
import {
  Array,
  Cause,
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Metric,
  Option,
  Queue,
  Ref,
  Stream,
  type Tracer
} from "effect"
import { identity } from "effect/Function"
import * as Telemetry from "./Telemetry.ts"
import { WorkshopChange, WorkshopRoom } from "./WorkshopRoom.ts"

export const BATCH_WINDOW = Duration.millis(150)

// Sliding is safe: each snapshot is complete, so only the newest matters.
const STREAM_BUFFER = 8

export class LiveStreams extends Context.Service<
  LiveStreams,
  {
    readonly participant: (
      participant: Participant
    ) => Effect.Effect<Stream.Stream<ParticipantLiveMessage>, JoinCodeChanged>
    readonly poll: (
      pollId: PollId
    ) => Effect.Effect<Stream.Stream<ResultsLiveMessage>, PollNotFound>
    readonly presentation: (
      presentationId: PresentationId
    ) => Effect.Effect<
      Stream.Stream<PresenterLiveMessage>,
      PresentationNotFound
    >
  }
>()("workshop/LiveStreams") {}

export interface LiveStreamsOptions {
  readonly room: WorkshopRoom["Service"]
  // Keeps the request's event, and its telemetry exporters, open until the
  // flush finishes.
  readonly schedule: (effect: Effect.Effect<void>) => Effect.Effect<void>
}

export const make = Effect.fnUntraced(
  function*({ room, schedule }: LiveStreamsOptions) {
    const participants = makeTopic<ParticipantId, ParticipantLiveMessage>()
    const polls = makeTopic<PollId, ResultsLiveMessage>()
    const presentations = makeTopic<PresentationId, PresenterLiveMessage>()
    const pending = yield* Ref.make(Option.none<Pending>())

    // Reads once up front so a missing Poll or Presentation is an error
    // response, not a stream. The stream subscribes before its first read so
    // it misses no change in between.
    const subscriber = <A, K extends string | number, S, M, E>({
      role,
      keyAttribute,
      topic,
      keyOf,
      read,
      toMessage
    }: {
      readonly role: Telemetry.LiveRole
      readonly keyAttribute: string
      readonly topic: Topic<K, M>
      readonly keyOf: (subject: A) => K
      readonly read: (subject: A) => Effect.Effect<S, E>
      readonly toMessage: (snapshot: S, traceparent: string | undefined) => M
    }) =>
      Effect.fnUntraced(
        function*(subject: A) {
          const key = keyOf(subject)
          yield* Effect.annotateCurrentSpan(keyAttribute, key)
          yield* read(subject)
          const traceparent = yield* Telemetry.currentTraceparent

          return Stream.callback<M>(
            Effect.fnUntraced(function*(queue) {
              yield* Effect.acquireRelease(
                Effect.sync(() => topic.add(key, queue)),
                () => Effect.sync(() => topic.remove(key, queue))
              )

              const maybeFirst = yield* Effect.option(read(subject))
              if (Option.isNone(maybeFirst)) {
                // Deleted (or the Join Code changed) since the up-front read.
                yield* Queue.end(queue)

                return
              }

              Queue.offerUnsafe(queue, toMessage(maybeFirst.value, traceparent))
            }),
            { bufferSize: STREAM_BUFFER, strategy: "sliding" }
          )
        },
        Effect.withSpan("LiveStreams.subscribe", {
          attributes: { [Telemetry.Attr.liveRole]: role }
        })
      )

    const flush = Effect.gen(function*() {
      const maybeBatch = yield* Ref.getAndSet(pending, Option.none())
      if (Option.isNone(maybeBatch)) {
        return
      }

      const batch = maybeBatch.value
      yield* broadcast(batch).pipe(
        Effect.withSpan("LiveStreams.flush", {
          root: true,
          links: batch.links.map((span) => ({ span, attributes: {} })),
          attributes: {
            [Telemetry.Attr.liveBatchChanges]: batch.changes,
            [Telemetry.Attr.liveBatchAllParticipants]: batch.allParticipants
          }
        })
      )
    })

    const broadcast = Effect.fnUntraced(function*(batch: Pending) {
      const startedAt = yield* Clock.currentTimeMillis
      const traceparent = yield* Telemetry.currentTraceparent
      const stats = emptyStats()

      const push = <K, M>(
        topic: Topic<K, M>,
        { role, key, message }: {
          readonly role: Telemetry.LiveRole
          readonly key: K
          readonly message: M
        }
      ) => {
        for (const queue of topic.get(key)) {
          stats.recipients[role]++
          if (Queue.offerUnsafe(queue, message)) {
            stats.messages[role]++
          } else {
            stats.sendFailures[role]++
          }
        }
      }

      const guarded = <E>(
        what: string,
        attributes: Record<string, unknown>,
        effect: Effect.Effect<void, E>
      ) =>
        effect.pipe(
          Effect.catchCause((cause) =>
            Effect.gen(function*() {
              stats.snapshotFailures++
              yield* Effect.logError(
                `Live ${what} snapshot failed`,
                Cause.squash(cause)
              ).pipe(
                Effect.annotateLogs(attributes)
              )
            })
          )
        )

      const participantIds = batch.allParticipants
        ? participants.keys()
        : [...batch.participants].filter((participantId) =>
          participants.has(participantId)
        )
      if (Array.isReadonlyArrayNonEmpty(participantIds)) {
        yield* guarded(
          "participant",
          { [Telemetry.Attr.liveRole]: "participant" },
          Effect.gen(function*() {
            const snapshots = yield* room.getParticipantSnapshots(
              participantIds
            )
            for (const [participantId, snapshot] of snapshots) {
              push(participants, {
                role: "participant",
                key: participantId,
                message: participantMessage(snapshot, traceparent)
              })
            }
          })
        )
      }
      for (const pollId of batch.polls) {
        if (!polls.has(pollId)) {
          continue
        }

        yield* guarded(
          "results",
          { [Telemetry.Attr.pollId]: pollId },
          room.getResults(pollId).pipe(
            Effect.map((snapshot) =>
              push(polls, {
                role: "poll",
                key: pollId,
                message: resultsMessage(snapshot, traceparent)
              })
            ),
            Effect.catchTag(
              "PollNotFound",
              () => Effect.sync(() => polls.drop(pollId))
            )
          )
        )
      }
      for (
        const presentationId of batch.allPresentations
          ? presentations.keys()
          : batch.presentations
      ) {
        if (!presentations.has(presentationId)) {
          continue
        }

        yield* guarded(
          "presenter",
          { [Telemetry.Attr.presentationId]: presentationId },
          room.getPresenterSnapshot(presentationId).pipe(
            Effect.map((snapshot) =>
              push(presentations, {
                role: "presentation",
                key: presentationId,
                message: presenterMessage(snapshot, traceparent)
              })
            ),
            Effect.catchTag(
              "PresentationNotFound",
              () => Effect.sync(() => presentations.drop(presentationId))
            )
          )
        )
      }

      const open = {
        participant: participants.size(),
        poll: polls.size(),
        presentation: presentations.size()
      }
      const durationMillis = (yield* Clock.currentTimeMillis) - startedAt
      yield* report(stats, { open, durationMillis })
    })

    const record = Effect.fnUntraced(function*(change: WorkshopChange) {
      if (WorkshopChange.$is("JoinCodeChanged")(change)) {
        // End Participant streams now, not in the next batch: the browser
        // reconnects and is refused.
        for (const queue of participants.all()) {
          Queue.endUnsafe(queue)
        }
      }
      // End these before the caller returns. A later insert can reuse the
      // row id inside the batch window, and a flush that reads by id would
      // hand the old stream the new row.
      if (WorkshopChange.$is("PollDeleted")(change)) {
        polls.drop(change.poll.pollId)
      }
      if (WorkshopChange.$is("PresentationDeleted")(change)) {
        presentations.drop(change.presentationId)
        for (const pollId of change.pollIds) {
          polls.drop(pollId)
        }
      }

      const maybeSpan = yield* Effect.option(Effect.currentSpan)
      const scheduled = yield* Ref.modify(pending, (maybeCurrent) => {
        const next = Option.getOrElse(maybeCurrent, emptyPending)
        addChange(next, change)
        next.changes++
        if (Option.isSome(maybeSpan)) {
          next.links.push(maybeSpan.value)
        }

        return [Option.isSome(maybeCurrent), Option.some(next)] as const
      })

      if (!scheduled) {
        yield* schedule(
          Effect.sleep(BATCH_WINDOW).pipe(
            Effect.andThen(flush),
            Telemetry.detached
          )
        )
      }
    })

    yield* room.onChange(record)

    return LiveStreams.of({
      participant: subscriber({
        role: "participant",
        keyAttribute: Telemetry.Attr.participantId,
        topic: participants,
        keyOf: (participant: Participant) => participant.id,
        read: room.getParticipantSnapshot,
        toMessage: participantMessage
      }),
      poll: subscriber({
        role: "poll",
        keyAttribute: Telemetry.Attr.pollId,
        topic: polls,
        keyOf: identity<PollId>,
        read: room.getResults,
        toMessage: resultsMessage
      }),
      presentation: subscriber({
        role: "presentation",
        keyAttribute: Telemetry.Attr.presentationId,
        topic: presentations,
        keyOf: identity<PresentationId>,
        read: room.getPresenterSnapshot,
        toMessage: presenterMessage
      })
    })
  }
)

export const LiveStreamsLayer = Layer.effect(
  LiveStreams,
  Effect.gen(function*() {
    const room = yield* WorkshopRoom
    const scope = yield* Effect.scope

    return yield* make({
      room,
      schedule: (effect) => Effect.asVoid(Effect.forkIn(effect, scope))
    })
  })
)

const ROLES: ReadonlyArray<Telemetry.LiveRole> = [
  "participant",
  "poll",
  "presentation"
]

interface Topic<K, M> {
  readonly add: (key: K, queue: Queue.Queue<M, Cause.Done>) => void
  readonly remove: (key: K, queue: Queue.Queue<M, Cause.Done>) => void
  readonly get: (key: K) => Iterable<Queue.Queue<M, Cause.Done>>
  readonly has: (key: K) => boolean
  readonly keys: () => Array<K>
  readonly all: () => Array<Queue.Queue<M, Cause.Done>>
  readonly size: () => number
  readonly drop: (key: K) => void
}

function makeTopic<K, M>(): Topic<K, M> {
  const byKey = new Map<K, Set<Queue.Queue<M, Cause.Done>>>()
  let size = 0
  return {
    add: (key, queue) => {
      const queues = byKey.get(key) ?? new Set()
      if (!queues.has(queue)) {
        size++
      }
      byKey.set(key, queues.add(queue))
    },
    remove: (key, queue) => {
      const queues = byKey.get(key)
      if (queues === undefined || !queues.delete(queue)) {
        return
      }

      size--
      if (queues.size === 0) {
        byKey.delete(key)
      }
    },
    get: (key) => byKey.get(key) ?? [],
    has: (key) => byKey.has(key),
    keys: () => [...byKey.keys()],
    all: () => [...byKey.values()].flatMap((queues) => [...queues]),
    size: () => size,
    drop: (key) => {
      const queues = byKey.get(key)
      if (queues === undefined) {
        return
      }

      byKey.delete(key)
      size -= queues.size
      for (const queue of queues) {
        Queue.endUnsafe(queue)
      }
    }
  }
}

const participantMessage = (
  snapshot: ParticipantSnapshot,
  traceparent: string | undefined
): ParticipantLiveMessage =>
  ParticipantLiveMessage.make({ snapshot, ...withTraceparent(traceparent) })

const resultsMessage = (
  snapshot: ResultsSnapshot,
  traceparent: string | undefined
): ResultsLiveMessage =>
  ResultsLiveMessage.make({ snapshot, ...withTraceparent(traceparent) })

const presenterMessage = (
  snapshot: PresenterSnapshot,
  traceparent: string | undefined
): PresenterLiveMessage =>
  PresenterLiveMessage.make({ snapshot, ...withTraceparent(traceparent) })

const withTraceparent = (
  traceparent: string | undefined
) => (traceparent === undefined ? {} : { traceparent })

interface Pending {
  allParticipants: boolean
  allPresentations: boolean
  changes: number
  readonly participants: Set<ParticipantId>
  readonly polls: Set<PollId>
  readonly presentations: Set<PresentationId>
  readonly links: Array<Tracer.Span>
}

function emptyPending(): Pending {
  return {
    allParticipants: false,
    allPresentations: false,
    changes: 0,
    participants: new Set(),
    polls: new Set(),
    presentations: new Set(),
    links: []
  }
}

function addChange(pending: Pending, change: WorkshopChange): void {
  WorkshopChange.$match(change, {
    ActivePollChanged: ({ polls }) => {
      pending.allParticipants = true
      for (const poll of polls) {
        pending.polls.add(poll.pollId)
        pending.presentations.add(poll.presentationId)
      }
    },
    PollChanged: ({ poll, notifiesParticipants }) => {
      pending.allParticipants ||= notifiesParticipants
      pending.polls.add(poll.pollId)
      pending.presentations.add(poll.presentationId)
    },
    PollDeleted: ({ poll, notifiesParticipants }) => {
      pending.allParticipants ||= notifiesParticipants
      pending.presentations.add(poll.presentationId)
    },
    ResponseChanged: ({ poll, participantId }) => {
      pending.participants.add(participantId)
      pending.polls.add(poll.pollId)
      pending.presentations.add(poll.presentationId)
    },
    JoinCodeChanged: () => {
      // Participant streams were already ended in `record`.
      pending.allPresentations = true
    },
    PresentationDeleted: ({ presentationId, pollIds }) => {
      pending.presentations.add(presentationId)
      for (const pollId of pollIds) {
        pending.polls.add(pollId)
      }
    }
  })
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

const report = Effect.fnUntraced(function*(
  stats: Stats,
  { open, durationMillis }: {
    readonly open: Record<Telemetry.LiveRole, number>
    readonly durationMillis: number
  }
) {
  const sum = (byRole: Record<Telemetry.LiveRole, number>) =>
    Array.reduce(ROLES, 0, (total, role) => total + byRole[role])
  const sendFailures = sum(stats.sendFailures)

  yield* Effect.annotateCurrentSpan({
    [Telemetry.Attr.liveBatchRecipientsParticipant]:
      stats.recipients.participant,
    [Telemetry.Attr.liveBatchRecipientsPoll]: stats.recipients.poll,
    [Telemetry.Attr.liveBatchRecipientsPresentation]:
      stats.recipients.presentation,
    [Telemetry.Attr.liveBatchMessages]: sum(stats.messages),
    [Telemetry.Attr.liveBatchSendFailures]: sendFailures,
    [Telemetry.Attr.liveBatchSnapshotFailures]: stats.snapshotFailures
  })

  for (const role of ROLES) {
    yield* Metric.update(
      Metric.withAttributes(Telemetry.liveStreams, { role }),
      open[role]
    )
    if (stats.messages[role] > 0) {
      yield* Telemetry.record(
        Telemetry.broadcastMessages,
        stats.messages[role],
        { role }
      )
    }
    if (stats.sendFailures[role] > 0) {
      yield* Telemetry.record(
        Telemetry.sendFailures,
        stats.sendFailures[role],
        { role }
      )
    }
  }
  yield* Telemetry.record(Telemetry.broadcastDuration, durationMillis)

  if (sendFailures > 0) {
    yield* Effect.logWarning("Some live messages could not be pushed").pipe(
      Effect.annotateLogs({
        [Telemetry.Attr.liveBatchSendFailures]: sendFailures,
        [Telemetry.Attr.liveBatchMessages]: sum(stats.messages)
      })
    )
  }
})
