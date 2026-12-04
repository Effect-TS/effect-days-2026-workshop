// Never record the Join Code, cookie values, Presenter Token secrets, the Access
// JWT, Facilitator emails (only `Auth.facilitatorId`), Word Cloud entry text
// (only its length) or response bodies.
import { Context, Effect, Metric, Option, References, Tracer } from "effect"
import { SecureRandom } from "effect/crypto"
import { HttpTraceContext } from "effect/http"

export const Attr = {
  presentationId: "workshop.presentation.id",
  pollId: "workshop.poll.id",
  pollKind: "workshop.poll.kind",
  pollStatus: "workshop.poll.status",
  pollStatusFrom: "workshop.poll.status.from",
  pollStatusTo: "workshop.poll.status.to",
  actor: "workshop.actor",
  participantId: "workshop.participant.id",
  facilitatorId: "workshop.facilitator.id",
  presenterTokenId: "workshop.presenter_token.id",
  responseKind: "workshop.response.kind",
  responseReplaced: "workshop.response.replaced",
  entryLength: "workshop.entry.length",
  authGate: "workshop.auth.gate",
  authResult: "workshop.auth.result",
  authReason: "workshop.auth.reason",
  joinReturning: "workshop.join.returning",
  joinCodeVersion: "workshop.join_code.version",
  liveRole: "workshop.live.role",
  liveBatchChanges: "workshop.live.batch.changes",
  liveBatchAllParticipants: "workshop.live.batch.all_participants",
  liveBatchRecipientsParticipant: "workshop.live.batch.recipients.participant",
  liveBatchRecipientsPoll: "workshop.live.batch.recipients.poll",
  liveBatchRecipientsPresentation:
    "workshop.live.batch.recipients.presentation",
  liveBatchMessages: "workshop.live.batch.messages",
  liveBatchSendFailures: "workshop.live.batch.send_failures",
  liveBatchSnapshotFailures: "workshop.live.batch.snapshot_failures",
  timedPollSeconds: "workshop.timed_poll.seconds",
  webhookColdStart: "workshop.webhook.cold_start"
} as const

export type Actor = "participant" | "facilitator" | "deck"

export type LiveRole = "participant" | "poll" | "presentation"

export const responses = Metric.counter("workshop.responses", {
  description: "Responses stored or refused",
  incremental: true
})

export const pollTransitions = Metric.counter("workshop.poll.transitions", {
  description: "Poll status changes",
  incremental: true
})

export const authFailures = Metric.counter("workshop.auth.failures", {
  description: "Requests an auth gate turned away",
  incremental: true
})

export const joins = Metric.counter("workshop.joins", {
  description: "Join attempts",
  incremental: true
})

export const liveStreams = Metric.gauge("workshop.live.streams", {
  description: "Open live streams"
})

export const broadcastDuration = Metric.histogram(
  "workshop.live.broadcast.duration",
  {
    description: "Duration of one live broadcast in milliseconds",
    boundaries: [5, 10, 25, 50, 100, 250, 500, 1000, 2500]
  }
)

export const broadcastMessages = Metric.counter(
  "workshop.live.broadcast.messages",
  {
    description: "Live messages sent",
    incremental: true
  }
)

export const sendFailures = Metric.counter("workshop.live.send.failures", {
  description: "Live messages that could not be pushed",
  incremental: true
})

export const timedPollsStarted = Metric.counter(
  "workshop.timed_polls.started",
  { description: "Timed Polls started", incremental: true }
)

export const timedPollsClosed = Metric.counter("workshop.timed_polls.closed", {
  description: "Timed Polls that closed and delivered their results",
  incremental: true
})

export const timedPollsFailed = Metric.counter("workshop.timed_polls.failed", {
  description: "Timed Polls that failed before delivering their results",
  incremental: true
})

export type DeliveryOutcome = "ok" | "retried" | "failed"

export const timedPollDeliveries = Metric.counter(
  "workshop.timed_polls.deliveries",
  {
    description:
      "Timed Poll results deliveries, one per run, by outcome: ok on the first attempt, retried after a failed one, failed when every attempt failed",
    incremental: true
  }
)

// Around the sink's 1-second timeout, which caps an attempt.
export const timedPollDeliveryDuration = Metric.histogram(
  "workshop.timed_polls.delivery.duration",
  {
    description: "Duration of one results delivery attempt in milliseconds",
    boundaries: [10, 25, 50, 100, 250, 500, 750, 1000, 1500, 2500]
  }
)

export const webhookReceived = Metric.counter("workshop.webhook.received", {
  description: "Results deliveries the dev webhook receiver stored",
  incremental: true
})

export const CurrentActor = Context.Reference<Actor | "system">(
  "workshop/Telemetry/CurrentActor",
  {
    defaultValue: () => "system"
  }
)

export const asActor =
  (actor: Actor, identity: Record<string, unknown>) =>
  <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> => {
    const attributes = { [Attr.actor]: actor, ...identity }
    return Effect.andThen(
      Effect.annotateCurrentSpan(attributes),
      self.pipe(
        Effect.annotateSpans(attributes),
        Effect.annotateLogs(attributes),
        Effect.provideService(CurrentActor, actor)
      )
    )
  }

export const currentTraceparent: Effect.Effect<string | undefined> = Effect.gen(
  function*() {
    if ((yield* Tracer.Tracer) === Tracer.nativeTracer) {
      return undefined
    }

    const maybeSpan = yield* Effect.option(Effect.currentSpan)

    return Option.isSome(maybeSpan) && maybeSpan.value.sampled
      ? HttpTraceContext.toHeaders(maybeSpan.value).traceparent
      : undefined
  }
)

export const detached = <A, E, R>(
  self: Effect.Effect<A, E, R>
): Effect.Effect<A, E, R> =>
  self.pipe(
    Effect.provideService(References.TracerSpanAnnotations, {}),
    Effect.provideService(References.TracerSpanLinks, []),
    Effect.provideService(References.CurrentLogAnnotations, {}),
    Effect.provideService(CurrentActor, "system")
  )

/**
 * Adds an `isolate` label: counters live in the isolate's memory and restart
 * from zero in a new one, and every event exports them without a start time,
 * so each isolate needs its own series for a backend to tell a restart from a
 * counter that didn't move.
 */
export const record = (
  metric: Metric.Metric<number, unknown>,
  value: number,
  labels: Record<string, string> = {}
) =>
  Metric.update(
    Metric.withAttributes(metric, { ...labels, isolate: isolateId() }),
    value
  )

export const count = (
  metric: Metric.Metric<number, unknown>,
  labels: Record<string, string> = {}
) => record(metric, 1, labels)

/**
 * Reads the series that `record` and `count` update in this isolate.
 * `Metric.value` matches attributes exactly, so reading the bare metric would
 * miss the `isolate` label and return an empty series.
 */
export const value = <State>(
  metric: Metric.Metric<number, State>,
  labels: Record<string, string> = {}
): Effect.Effect<State> =>
  Metric.value(
    Metric.withAttributes(metric, { ...labels, isolate: isolateId() })
  )

let isolate: string | undefined

// Made on first use: Workers can't generate random values at module load.
function isolateId(): string {
  isolate ??= SecureRandom.uuidV4Unsafe()
  return isolate
}
