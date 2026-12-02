/**
 * Application telemetry: the attribute keys, metrics and small span, log and
 * metric helpers the server's code shares.
 *
 * Alchemy builds the OTLP exporters per event when `OTEL_EXPORTER_OTLP_ENDPOINT`
 * is bound (`OtlpConfig.ts`), so nothing here exports on its own. Without an
 * exporter every helper is cheap: spans go to Effect's native tracer and are
 * dropped. How HTTP requests are traced is in `HttpTracing.ts`, and the auth
 * gates' tracing in `Auth.ts`.
 *
 * Never record the Join Code, cookie values, Embed Key secrets, the Access
 * JWT, Facilitator emails (only `Auth.facilitatorId`), Word Cloud entry text
 * (only its length) or response bodies.
 */
import { Context, Effect, Metric, Option, References, Tracer } from "effect"
import { SecureRandom } from "effect/crypto"
import { HttpTraceContext } from "effect/http"

/** Span and log attribute keys. Values are ids, enums, counts or lengths, never user content. */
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
  embedKeyId: "workshop.embed_key.id",
  responseKind: "workshop.response.kind",
  responseReplaced: "workshop.response.replaced",
  entryLength: "workshop.entry.length",
  authGate: "workshop.auth.gate",
  authResult: "workshop.auth.result",
  authReason: "workshop.auth.reason",
  joinReturning: "workshop.join.returning",
  liveRole: "workshop.live.role",
  liveCloseCode: "workshop.live.close.code",
  liveBatchChanges: "workshop.live.batch.changes",
  liveBatchAllParticipants: "workshop.live.batch.all_participants",
  liveBatchRecipientsParticipant: "workshop.live.batch.recipients.participant",
  liveBatchRecipientsPoll: "workshop.live.batch.recipients.poll",
  liveBatchRecipientsPresentation: "workshop.live.batch.recipients.presentation",
  liveBatchMessages: "workshop.live.batch.messages",
  liveBatchSendFailures: "workshop.live.batch.send_failures",
  liveBatchSnapshotFailures: "workshop.live.batch.snapshot_failures",
  startDurationMs: "workshop.do.start.duration_ms"
} as const

/** Who is acting on a request, set once by the auth gate. */
export type Actor = "participant" | "facilitator" | "embed"

/** What a live socket is for, from its tags. */
export type LiveRole = "participant" | "poll" | "presentation"

/** Responses stored or refused. Labels: `poll.kind`, `outcome` (`stored` or an error tag), `replaced`. */
export const responses = Metric.counter("workshop.responses", {
  description: "Responses stored or refused",
  incremental: true
})

/** Poll status changes. Labels: `from`, `to`, `actor`. */
export const pollTransitions = Metric.counter("workshop.poll.transitions", {
  description: "Poll status changes",
  incremental: true
})

/** Requests an auth gate turned away. Labels: `gate`, `reason`. */
export const authFailures = Metric.counter("workshop.auth.failures", {
  description: "Requests an auth gate turned away",
  incremental: true
})

/** Join attempts. Labels: `outcome` (`joined` or an error tag), `returning`. */
export const joins = Metric.counter("workshop.joins", { description: "Join attempts", incremental: true })

/** Open live sockets, sampled at each broadcast. Label: `role`. */
export const liveSockets = Metric.gauge("workshop.live.sockets", { description: "Open live sockets" })

/** How long one broadcast (a flushed batch) took, in milliseconds. */
export const broadcastDuration = Metric.histogram("workshop.live.broadcast.duration", {
  description: "Duration of one live broadcast in milliseconds",
  boundaries: [5, 10, 25, 50, 100, 250, 500, 1000, 2500]
})

/** Live messages sent. Label: `role`. */
export const broadcastMessages = Metric.counter("workshop.live.broadcast.messages", {
  description: "Live messages sent",
  incremental: true
})

/** Live messages that could not be sent. Label: `role`. */
export const sendFailures = Metric.counter("workshop.live.send.failures", {
  description: "Live messages that could not be sent",
  incremental: true
})

/** Workshop Durable Object starts (in-memory activations). */
export const durableObjectStarts = Metric.counter("workshop.do.starts", {
  description: "Workshop Durable Object starts",
  incremental: true
})

/** The actor of the current request, for metric labels. Spans get it through {@link asActor}. */
export const CurrentActor = Context.Reference<Actor | "system">("workshop/Telemetry/CurrentActor", {
  defaultValue: () => "system"
})

/**
 * Runs `self` as `actor`: annotates the current span (the request's server
 * span) and every span and log inside with the actor and its identity
 * attributes, and sets {@link CurrentActor} for metric labels.
 */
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

/** The `traceparent` of the current span, or undefined when nothing is exporting it. */
export const currentTraceparent: Effect.Effect<string | undefined> = Effect.gen(function* () {
  if ((yield* Tracer.Tracer) === Tracer.nativeTracer) return undefined
  const span = yield* Effect.option(Effect.currentSpan)
  return Option.isSome(span) && span.value.sampled ? HttpTraceContext.toHeaders(span.value).traceparent : undefined
})

/**
 * Cuts work handed off from a request loose from it: no inherited span
 * annotations, links, log annotations or actor. For a background task that
 * starts its own root span.
 */
export const detached = <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
  self.pipe(
    Effect.provideService(References.TracerSpanAnnotations, {}),
    Effect.provideService(References.TracerSpanLinks, []),
    Effect.provideService(References.CurrentLogAnnotations, {}),
    Effect.provideService(CurrentActor, "system")
  )

/**
 * Updates a counter or histogram with `labels` and this isolate's `isolate`
 * label. Counters live in the isolate's memory and start from zero in a new
 * one, and every event exports them without a start time, so each isolate
 * needs its own series for a backend to tell a restart from a counter that
 * didn't move. Gauges don't need it: set them with `Metric.update` directly.
 */
export const record = (metric: Metric.Metric<number, unknown>, value: number, labels: Record<string, string> = {}) =>
  Metric.update(Metric.withAttributes(metric, { ...labels, isolate: isolateId() }), value)

/** Increments `metric` by one with `labels` (see {@link record}). */
export const count = (metric: Metric.Metric<number, unknown>, labels: Record<string, string> = {}) =>
  record(metric, 1, labels)

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

let isolate: string | undefined

/** A random id for this isolate, made on first use: Workers can't generate random values at module load. */
function isolateId(): string {
  isolate ??= SecureRandom.uuidV4Unsafe()
  return isolate
}
