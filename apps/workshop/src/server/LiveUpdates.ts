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
  MutableRef,
  Option,
  PubSub,
  RcMap,
  Ref,
  Stream,
  type Tracer
} from "effect"
import { WorkshopChange } from "./RoomChanges.ts"
import * as Telemetry from "./Telemetry.ts"
import { WorkshopRoom } from "./WorkshopRoom.ts"

export const BATCH_WINDOW = Duration.millis(150)

// Sliding is safe: each snapshot is complete, so only the newest matters.
const FEED_BUFFER = 8

export class LiveUpdates extends Context.Service<
  LiveUpdates,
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
>()("workshop/LiveUpdates") {}

export interface LiveUpdatesOptions {
  readonly room: WorkshopRoom["Service"]
  // Keeps the request's event, and its telemetry exporters, open until the
  // flush finishes.
  readonly schedule: (effect: Effect.Effect<void>) => Effect.Effect<void>
}

export const make = Effect.fnUntraced(
  function*({ room, schedule }: LiveUpdatesOptions) {
    const participants = yield* makeFeeds<
      ParticipantId,
      ParticipantLiveMessage
    >()
    const polls = yield* makeFeeds<PollId, ResultsLiveMessage>()
    const presentations = yield* makeFeeds<
      PresentationId,
      PresenterLiveMessage
    >()
    const pending = yield* Ref.make<ReadonlyArray<Recorded>>([])

    // Reads once up front so a missing Poll or Presentation is an error
    // response, not a stream. The stream subscribes before its first read so
    // it misses no change in between.
    const subscriber = <Subject, K, S, M, E>(
      feeds: Feeds<K, M>,
      { role, keyAttribute, keyOf, read, toMessage }: {
        readonly role: Telemetry.LiveRole
        readonly keyAttribute: string
        readonly keyOf: (subject: Subject) => K
        readonly read: (subject: Subject) => Effect.Effect<S, E>
        readonly toMessage: (snapshot: S, traceparent: string | undefined) => M
      }
    ) =>
      Effect.fnUntraced(
        function*(subject: Subject) {
          const key = keyOf(subject)
          yield* Effect.annotateCurrentSpan(keyAttribute, key)
          yield* read(subject)
          const traceparent = yield* Telemetry.currentTraceparent

          return Stream.unwrap(Effect.gen(function*() {
            const feed = yield* RcMap.get(feeds, key)
            yield* Effect.acquireRelease(
              countSubscriber(role, feed, 1),
              () => countSubscriber(role, feed, -1)
            )
            const subscription = yield* PubSub.subscribe(feed.pubsub)

            const maybeFirst = yield* Effect.option(read(subject))
            if (Option.isNone(maybeFirst)) {
              // Deleted (or the Join Code changed) since the up-front read.
              return Stream.empty
            }

            return Stream.fromSubscription(subscription).pipe(
              Stream.prepend([toMessage(maybeFirst.value, traceparent)])
            )
          }))
        },
        Effect.withSpan("LiveUpdates.subscribe", {
          attributes: { [Telemetry.Attr.liveRole]: role }
        })
      )

    const readEach = <K extends string | number, S, E>(
      keys: ReadonlyArray<K>,
      { what, keyAttribute, read }: {
        readonly what: string
        readonly keyAttribute: string
        readonly read: (key: K) => Effect.Effect<Option.Option<S>, E>
      }
    ) =>
      Effect.forEach(keys, (key) =>
        read(key).pipe(
          Effect.map((maybeSnapshot) =>
            Option.match(maybeSnapshot, {
              onNone: () => nothingRead,
              onSome: (snapshot) => ({
                snapshots: [[key, snapshot] as const],
                failures: 0
              })
            })
          ),
          logFailure(what, { [keyAttribute]: key })
        )).pipe(Effect.map(combineReads))

    const refreshes = {
      participant: {
        feeds: participants,
        toMessage: participantMessage,
        read: (participantIds: ReadonlyArray<ParticipantId>) =>
          room.getParticipantSnapshots(participantIds).pipe(
            Effect.map((snapshots) => ({
              snapshots: [...snapshots],
              failures: 0
            })),
            logFailure("participant", {
              [Telemetry.Attr.liveRole]: "participant"
            })
          )
      },
      poll: {
        feeds: polls,
        toMessage: resultsMessage,
        read: (pollIds: ReadonlyArray<PollId>) =>
          readEach(pollIds, {
            what: "results",
            keyAttribute: Telemetry.Attr.pollId,
            read: (pollId) =>
              room.getResults(pollId).pipe(
                Effect.asSome,
                Effect.catchTag(
                  "PollNotFound",
                  () => Effect.as(endFeed(polls, pollId), Option.none())
                )
              )
          })
      },
      presentation: {
        feeds: presentations,
        toMessage: presenterMessage,
        read: (presentationIds: ReadonlyArray<PresentationId>) =>
          readEach(presentationIds, {
            what: "presenter",
            keyAttribute: Telemetry.Attr.presentationId,
            read: (presentationId) =>
              room.getPresenterSnapshot(presentationId).pipe(
                Effect.asSome,
                Effect.catchTag("PresentationNotFound", () =>
                  Effect.as(
                    endFeed(presentations, presentationId),
                    Option.none()
                  ))
              )
          })
      }
    } satisfies { readonly [R in Telemetry.LiveRole]: unknown }

    // Reads a fresh snapshot for every key someone is subscribed to and
    // publishes it.
    const refresh = Effect.fnUntraced(function*<K, S, M>(
      { feeds, toMessage, read }: {
        readonly feeds: Feeds<K, M>
        readonly toMessage: (snapshot: S, traceparent: string | undefined) => M
        readonly read: (keys: ReadonlyArray<K>) => Effect.Effect<Read<K, S>>
      },
      keys: Iterable<K>,
      traceparent: string | undefined
    ) {
      const subscribed = yield* Effect.filter(
        keys,
        (key) => RcMap.has(feeds, key)
      )
      if (subscribed.length === 0) {
        return emptyTally
      }

      const { snapshots, failures } = yield* read(subscribed)
      const tallies = yield* Effect.forEach(
        snapshots,
        ([key, snapshot]) =>
          publish(feeds, key, toMessage(snapshot, traceparent))
      )
      return { ...sumTallies(tallies), snapshotFailures: failures }
    })

    const flush = Effect.gen(function*() {
      const recorded = yield* Ref.getAndSet(pending, [])
      if (!Array.isReadonlyArrayNonEmpty(recorded)) {
        return
      }

      const batch = combineTargets(
        recorded.map(({ change }) => targetsOf(change))
      )
      yield* broadcast(batch).pipe(
        Effect.withSpan("LiveUpdates.flush", {
          root: true,
          links: Array.getSomes(recorded.map(({ maybeSpan }) => maybeSpan))
            .map((span) => ({ span, attributes: {} })),
          attributes: {
            [Telemetry.Attr.liveBatchChanges]: recorded.length,
            [Telemetry.Attr.liveBatchAllParticipants]: batch.allParticipants
          }
        })
      )
    })

    const broadcast = Effect.fnUntraced(function*(batch: Targets) {
      const startedAt = yield* Clock.currentTimeMillis
      const traceparent = yield* Telemetry.currentTraceparent

      const tallies: Record<Telemetry.LiveRole, Tally> = {
        participant: yield* refresh(
          refreshes.participant,
          batch.allParticipants
            ? yield* RcMap.keys(participants)
            : batch.participants,
          traceparent
        ),
        poll: yield* refresh(refreshes.poll, batch.polls, traceparent),
        presentation: yield* refresh(
          refreshes.presentation,
          batch.allPresentations
            ? yield* RcMap.keys(presentations)
            : batch.presentations,
          traceparent
        )
      }

      const durationMillis = (yield* Clock.currentTimeMillis) - startedAt
      yield* report(tallies, durationMillis)
    })

    // Ends these streams now, not in the next batch: the browser reconnects
    // and is refused.
    const endStreams = (change: WorkshopChange) =>
      WorkshopChange.$match(change, {
        JoinCodeChanged: () => endAllFeeds(participants),
        PollDeleted: ({ poll }) => endFeed(polls, poll.pollId),
        PresentationDeleted: ({ presentationId, pollIds }) =>
          Effect.andThen(
            endFeed(presentations, presentationId),
            Effect.forEach(pollIds, (pollId) => endFeed(polls, pollId), {
              discard: true
            })
          ),
        ActivePollChanged: () => Effect.void,
        PollChanged: () => Effect.void,
        ResponseChanged: () => Effect.void
      })

    const record = Effect.fnUntraced(function*(change: WorkshopChange) {
      yield* endStreams(change)

      const maybeSpan = yield* Effect.option(Effect.currentSpan)
      const isFirst = yield* Ref.modify(pending, (recorded) => [
        recorded.length === 0,
        [...recorded, { change, maybeSpan }]
      ])
      if (isFirst) {
        yield* schedule(
          Effect.sleep(BATCH_WINDOW).pipe(
            Effect.andThen(flush),
            Telemetry.detached
          )
        )
      }
    })

    yield* room.onChange(record)

    return LiveUpdates.of({
      participant: subscriber(participants, {
        role: "participant",
        keyAttribute: Telemetry.Attr.participantId,
        keyOf: (participant: Participant) => participant.id,
        read: room.getParticipantSnapshot,
        toMessage: participantMessage
      }),
      poll: subscriber(polls, {
        role: "poll",
        keyAttribute: Telemetry.Attr.pollId,
        keyOf: (pollId: PollId) => pollId,
        read: room.getResults,
        toMessage: resultsMessage
      }),
      presentation: subscriber(presentations, {
        role: "presentation",
        keyAttribute: Telemetry.Attr.presentationId,
        keyOf: (presentationId: PresentationId) => presentationId,
        read: room.getPresenterSnapshot,
        toMessage: presenterMessage
      })
    })
  }
)

export const LiveUpdatesLayer = Layer.effect(
  LiveUpdates,
  Effect.gen(function*() {
    const room = yield* WorkshopRoom
    const scope = yield* Effect.scope

    return yield* make({
      room,
      schedule: (effect) => Effect.asVoid(Effect.forkIn(effect, scope))
    })
  })
)

/**
 * One subject's open streams. The `RcMap` creates it for the first stream
 * and shuts it down after the last one closes.
 */
interface Feed<M> {
  readonly pubsub: PubSub.PubSub<M>
  readonly subscribers: MutableRef.MutableRef<number>
}

type Feeds<K, M> = RcMap.RcMap<K, Feed<M>>

const makeFeeds = <K, M>() =>
  RcMap.make({
    lookup: (_key: K) =>
      Effect.acquireRelease(PubSub.sliding<M>(FEED_BUFFER), PubSub.shutdown)
        .pipe(
          Effect.map((pubsub): Feed<M> => ({
            pubsub,
            subscribers: MutableRef.make(0)
          }))
        )
  })

const countSubscriber = <M>(
  role: Telemetry.LiveRole,
  feed: Feed<M>,
  delta: 1 | -1
) =>
  Effect.andThen(
    Effect.sync(() => MutableRef.update(feed.subscribers, (n) => n + delta)),
    Metric.modify(
      Metric.withAttributes(Telemetry.liveStreams, { role }),
      delta
    )
  )

/** Shutting the PubSub down ends every stream on it. */
const endFeed = <K, M>(feeds: Feeds<K, M>, key: K) =>
  Effect.scoped(Effect.gen(function*() {
    const maybeFeed = yield* RcMap.getOption(feeds, key)
    yield* RcMap.invalidate(feeds, key)
    if (Option.isSome(maybeFeed)) {
      yield* PubSub.shutdown(maybeFeed.value.pubsub)
    }
  }))

const endAllFeeds = <K, M>(feeds: Feeds<K, M>) =>
  Effect.flatMap(
    RcMap.keys(feeds),
    (keys) =>
      Effect.forEach(Array.fromIterable(keys), (key) => endFeed(feeds, key), {
        discard: true
      })
  )

const publish = <K, M>(feeds: Feeds<K, M>, key: K, message: M) =>
  Effect.scoped(Effect.gen(function*() {
    const maybeFeed = yield* RcMap.getOption(feeds, key)
    if (Option.isNone(maybeFeed)) {
      return emptyTally
    }

    const { pubsub, subscribers } = maybeFeed.value
    const recipients = MutableRef.get(subscribers)
    const published = yield* PubSub.publish(pubsub, message)
    return {
      ...emptyTally,
      recipients,
      messages: published ? recipients : 0,
      sendFailures: published ? 0 : recipients
    }
  }))

/** Logs and counts a failed snapshot read, so the rest of the batch goes out. */
const logFailure =
  (what: string, annotations: Record<string, unknown>) =>
  <K, S, E>(
    self: Effect.Effect<Read<K, S>, E>
  ): Effect.Effect<Read<K, S>> =>
    self.pipe(
      Effect.catchCause((cause) =>
        Effect.logError(`Live ${what} snapshot failed`, Cause.squash(cause))
          .pipe(
            Effect.annotateLogs(annotations),
            Effect.as({ snapshots: [], failures: 1 })
          )
      )
    )

interface Read<K, S> {
  readonly snapshots: ReadonlyArray<readonly [K, S]>
  readonly failures: number
}

const nothingRead: Read<never, never> = { snapshots: [], failures: 0 }

const combineReads = <K, S>(reads: ReadonlyArray<Read<K, S>>): Read<K, S> => ({
  snapshots: reads.flatMap((read) => read.snapshots),
  failures: Array.reduce(reads, 0, (total, read) => total + read.failures)
})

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

interface Recorded {
  readonly change: WorkshopChange
  readonly maybeSpan: Option.Option<Tracer.Span>
}

/** Which streams a batch of changes refreshes. */
interface Targets {
  readonly allParticipants: boolean
  readonly allPresentations: boolean
  readonly participants: ReadonlyArray<ParticipantId>
  readonly polls: ReadonlyArray<PollId>
  readonly presentations: ReadonlyArray<PresentationId>
}

const noTargets: Targets = {
  allParticipants: false,
  allPresentations: false,
  participants: [],
  polls: [],
  presentations: []
}

const targetsOf = (change: WorkshopChange): Targets =>
  WorkshopChange.$match(change, {
    ActivePollChanged: ({ polls }) => ({
      ...noTargets,
      allParticipants: true,
      polls: polls.map((poll) => poll.pollId),
      presentations: polls.map((poll) => poll.presentationId)
    }),
    PollChanged: ({ poll, notifiesParticipants }) => ({
      ...noTargets,
      allParticipants: notifiesParticipants,
      polls: [poll.pollId],
      presentations: [poll.presentationId]
    }),
    PollDeleted: ({ poll, notifiesParticipants }) => ({
      ...noTargets,
      allParticipants: notifiesParticipants,
      presentations: [poll.presentationId]
    }),
    ResponseChanged: ({ poll, participantId }) => ({
      ...noTargets,
      participants: [participantId],
      polls: [poll.pollId],
      presentations: [poll.presentationId]
    }),
    // Participant streams were already ended in `endStreams`.
    JoinCodeChanged: () => ({ ...noTargets, allPresentations: true }),
    // Its Presenter and results streams were already ended in `endStreams`.
    PresentationDeleted: () => noTargets
  })

const combineTargets = (targets: ReadonlyArray<Targets>): Targets => ({
  allParticipants: targets.some((target) => target.allParticipants),
  allPresentations: targets.some((target) => target.allPresentations),
  participants: Array.dedupe(targets.flatMap((target) => target.participants)),
  polls: Array.dedupe(targets.flatMap((target) => target.polls)),
  presentations: Array.dedupe(
    targets.flatMap((target) => target.presentations)
  )
})

interface Tally {
  readonly recipients: number
  readonly messages: number
  readonly sendFailures: number
  readonly snapshotFailures: number
}

const emptyTally: Tally = {
  recipients: 0,
  messages: 0,
  sendFailures: 0,
  snapshotFailures: 0
}

const sumTallies = (tallies: Iterable<Tally>): Tally =>
  Array.reduce(tallies, emptyTally, (total, tally) => ({
    recipients: total.recipients + tally.recipients,
    messages: total.messages + tally.messages,
    sendFailures: total.sendFailures + tally.sendFailures,
    snapshotFailures: total.snapshotFailures + tally.snapshotFailures
  }))

const report = Effect.fnUntraced(function*(
  tallies: Record<Telemetry.LiveRole, Tally>,
  durationMillis: number
) {
  const total = sumTallies(Object.values(tallies))

  yield* Effect.annotateCurrentSpan({
    [Telemetry.Attr.liveBatchRecipientsParticipant]:
      tallies.participant.recipients,
    [Telemetry.Attr.liveBatchRecipientsPoll]: tallies.poll.recipients,
    [Telemetry.Attr.liveBatchRecipientsPresentation]:
      tallies.presentation.recipients,
    [Telemetry.Attr.liveBatchMessages]: total.messages,
    [Telemetry.Attr.liveBatchSendFailures]: total.sendFailures,
    [Telemetry.Attr.liveBatchSnapshotFailures]: total.snapshotFailures
  })

  for (const [role, tally] of Object.entries(tallies)) {
    if (tally.messages > 0) {
      yield* Telemetry.record(Telemetry.broadcastMessages, tally.messages, {
        role
      })
    }
    if (tally.sendFailures > 0) {
      yield* Telemetry.record(Telemetry.sendFailures, tally.sendFailures, {
        role
      })
    }
  }
  yield* Telemetry.record(Telemetry.broadcastDuration, durationMillis)

  if (total.sendFailures > 0) {
    yield* Effect.logWarning("Some live messages could not be pushed").pipe(
      Effect.annotateLogs({
        [Telemetry.Attr.liveBatchSendFailures]: total.sendFailures,
        [Telemetry.Attr.liveBatchMessages]: total.messages
      })
    )
  }
})
