/**
 * Application telemetry: the attribute keys, metrics and small helpers the
 * server's spans and logs share, and the per-event layer the Worker and the
 * Durable Object hand to `Alchemy.Telemetry.layer`.
 *
 * Alchemy builds the OTLP exporters per event when `OTEL_EXPORTER_OTLP_ENDPOINT`
 * is bound, so nothing here exports on its own. Without an exporter every
 * helper is cheap: spans go to Effect's native tracer and are dropped.
 *
 * Never record the Join Code, cookie values, Embed Key secrets, the Access
 * JWT, Facilitator emails (only {@link facilitatorId}), Word Cloud entry text
 * (only its length) or response bodies.
 */
import {
  Api,
  CLOUDFLARE_ACCESS_JWT_HEADER,
  LIVE_TRACEPARENT_PARAM,
  LiveRoutes,
  OTLP_PROXY_PREFIX,
  type PollId,
  type PresentationId,
  STAND_IN_FACILITATOR_COOKIE,
  STAND_IN_FACILITATOR_HEADER
} from "@workshop/domain"
import {
  Clock,
  Config,
  Context,
  Effect,
  Layer,
  Logger,
  Metric,
  Option,
  Predicate,
  Redacted,
  References,
  type Result,
  Tracer
} from "effect"
import { Digest, SecureRandom } from "effect/crypto"
import { FindMyWay, Headers, HttpMiddleware, type HttpServerRequest, HttpTraceContext, UrlParams } from "effect/http"
import { HttpApi } from "effect/http-api"

/** Span and log attribute keys. Values are ids, enums, counts or lengths, never user content. */
export const Attr = {
  presentationId: "workshop.presentation.id",
  pollId: "workshop.poll.id",
  pollKind: "workshop.poll.kind",
  pollStatus: "workshop.poll.status",
  pollStatusFrom: "workshop.poll.status.from",
  pollStatusTo: "workshop.poll.status.to",
  revision: "workshop.revision",
  actor: "workshop.actor",
  participantId: "workshop.participant.id",
  facilitatorId: "workshop.facilitator.id",
  embedKeyId: "workshop.embed_key.id",
  responseKind: "workshop.response.kind",
  responseReplaced: "workshop.response.replaced",
  entryLength: "workshop.entry.length",
  outcome: "workshop.outcome",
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
  migrationTable: "workshop.migration.table",
  migrationName: "workshop.migration.name",
  migrationsApplied: "workshop.migrations.applied",
  startDurationMs: "workshop.do.start.duration_ms"
} as const

/**
 * The OTLP/HTTP base URL telemetry goes to, read from the Worker's env at
 * runtime. Empty (unbound) turns export and the browser OTLP proxy off.
 */
export const OtlpEndpoint = Config.String("OTEL_EXPORTER_OTLP_ENDPOINT").pipe(Config.withDefault(""))

/** OTLP headers (`key=value,...`, values URL-encoded), e.g. Grafana Cloud's `Authorization`. Empty when unbound. */
export const OtlpHeaders = Config.Redacted("OTEL_EXPORTER_OTLP_HEADERS").pipe(
  Config.map(Redacted.value),
  Config.withDefault("")
)

/**
 * The OTLP endpoint of the telemetry stack `alchemy dev` started
 * (`LocalTelemetry.ts`), if any. `alchemy.run.ts` provides it to the Worker's
 * declaration; at runtime it is always none.
 */
export const LocalCollector = Context.Reference<Option.Option<string>>("workshop/Telemetry/LocalCollector", {
  defaultValue: () => Option.none()
})

/**
 * The telemetry entries of the Worker's env, at deploy time. The endpoint is
 * `OTEL_EXPORTER_OTLP_ENDPOINT` when configured (`.env` under `alchemy dev`,
 * Infisical in production), else the local stack's. With neither, nothing is
 * bound, so production gets no telemetry binding unless one is configured.
 * Headers are bound as a secret.
 */
export const envBindings = Effect.gen(function* () {
  const configured = Option.filter(
    Option.map(yield* Config.option(Config.String("OTEL_EXPORTER_OTLP_ENDPOINT")), (value) => value.trim()),
    (value) => value !== ""
  )
  const target = Option.isSome(configured) ? configured : yield* LocalCollector
  const headers = Option.filter(
    yield* Config.option(Config.Redacted("OTEL_EXPORTER_OTLP_HEADERS")),
    (value) => Redacted.value(value).trim() !== ""
  )
  return {
    ...(Option.isSome(target) ? { OTEL_EXPORTER_OTLP_ENDPOINT: target.value } : {}),
    ...(Option.isSome(target) && Option.isSome(headers) ? { OTEL_EXPORTER_OTLP_HEADERS: headers.value } : {})
  }
})

/** Parses `OTEL_EXPORTER_OTLP_HEADERS` (`key=value,...`, values URL-encoded), as the exporters do. */
export const parseOtlpHeaders = (raw: string): Record<string, string> => {
  const headers: Record<string, string> = {}
  for (const entry of raw.split(",")) {
    const eq = entry.indexOf("=")
    const key = entry.slice(0, eq).trim()
    if (eq === -1 || key === "") continue
    const value = entry.slice(eq + 1).trim()
    try {
      headers[key] = decodeURIComponent(value)
    } catch {
      headers[key] = value
    }
  }
  return headers
}

/** Who is acting on a request, set once by the auth gate. */
export type Actor = "participant" | "facilitator" | "embed"

/** The three auth gates: Participant cookie, Facilitator identity, Embed Key. */
export type AuthGate = "participant" | "facilitator" | "embedKey"

/** Why an auth gate turned a request away. `unavailable` is a fault (the Access key set), not a bad credential. */
export type AuthReason = "missing" | "malformed" | "invalid" | "expired" | "unknown" | "revoked" | "unavailable"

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
 * The per-event layer for `Alchemy.Telemetry.layer`: HTTP server spans named
 * `METHOD /route/:template`, no spans for the OTLP proxy, and the sensitive
 * header and query parameter names redacted wherever they are rendered.
 */
export const EventLayer = Layer.suspend(() =>
  Layer.mergeAll(
    Layer.succeed(HttpMiddleware.SpanNameGenerator, serverSpanName),
    Layer.succeed(
      HttpMiddleware.TracerDisabledWhen,
      (request: HttpServerRequest.HttpServerRequest) =>
        isOtlpProxyRequest(request) || Option.isSome(queryTraceparent(request))
    ),
    Layer.succeed(Headers.CurrentRedactedNames, REDACTED_HEADERS),
    Layer.succeed(UrlParams.CurrentRedactedNames, REDACTED_URL_PARAMS)
  )
)

/** True for a browser's telemetry post to the OTLP proxy, which must not be traced itself. */
export const isOtlpProxyRequest = (request: HttpServerRequest.HttpServerRequest) =>
  request.url === OTLP_PROXY_PREFIX || request.url.startsWith(`${OTLP_PROXY_PREFIX}/`)

/**
 * The valid `traceparent` a WebSocket upgrade carries as a query parameter
 * (browsers can't set its headers), when it has no `traceparent` header.
 * The Worker traces such a request from it itself.
 */
export const queryTraceparent = (request: HttpServerRequest.HttpServerRequest): Option.Option<string> => {
  if (request.headers["traceparent"] !== undefined || request.headers["upgrade"]?.toLowerCase() !== "websocket") {
    return Option.none()
  }
  const query = request.url.indexOf("?")
  if (query === -1) return Option.none()
  const value = new URLSearchParams(request.url.slice(query + 1)).get(LIVE_TRACEPARENT_PARAM)
  if (value === null) return Option.none()
  return Option.map(HttpTraceContext.w3c(Headers.fromInput({ traceparent: value })), () => value)
}

/** `METHOD /route/:template` for a known route, else just the method. Never raw ids or query strings. */
export const serverSpanName = (request: HttpServerRequest.HttpServerRequest): string => {
  const found = routes.find(request.method, request.url)
  return found === undefined ? request.method : `${request.method} ${found.handler}`
}

/** Adds Effect's tracer logger, so logs also become events on the current span. Keeps the event's other loggers. */
export const withTracerLogger = <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
  Effect.updateService(self, Logger.CurrentLoggers, (loggers) => new Set([...loggers, Logger.tracerLogger]))

/** Adds a timestamped event to the current span, if there is one. */
export const event = (name: string, attributes: Record<string, unknown> = {}): Effect.Effect<void> =>
  Effect.flatMap(Effect.option(Effect.currentSpan), (span) =>
    Option.isNone(span)
      ? Effect.void
      : Effect.map(Clock.currentTimeNanos, (now) => span.value.event(name, now, attributes))
  )

/**
 * Annotates the operation's span: the current span, or, inside a SQL
 * transaction, the span that opened the transaction.
 */
export const annotateOperation = (attributes: Record<string, unknown>): Effect.Effect<void> =>
  Effect.flatMap(Effect.option(Effect.currentSpan), (span) =>
    Effect.sync(() => {
      if (Option.isNone(span)) return
      let target: Tracer.AnySpan = span.value
      if (target.name === "sql.transaction" && Option.isSome(target.parent)) {
        target = target.parent.value
      }
      if (target._tag !== "Span") return
      for (const [key, value] of Object.entries(attributes)) {
        target.attribute(key, value)
      }
    })
  )

/**
 * Marks a typed failure as an expected outcome: the span still fails, but
 * gets `workshop.outcome = <error _tag>`, so `status = error` with no outcome
 * finds the real faults. Use as an `Effect.fn` pipeable, inside the span.
 */
export const expected = <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
  Effect.tapError(self, (error) =>
    Predicate.hasProperty(error, "_tag") && typeof error._tag === "string"
      ? Effect.annotateCurrentSpan(Attr.outcome, error._tag)
      : Effect.void
  )

/**
 * `expected` for the body of a transaction: put it before `sql.withTransaction`
 * so the `sql.transaction` span records the outcome too. A `SqlError` is a
 * real fault and stays unmarked.
 */
export const expectedInTransaction = <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
  Effect.tapError(self, (error) =>
    Predicate.hasProperty(error, "_tag") && typeof error._tag === "string" && error._tag !== "SqlError"
      ? Effect.annotateCurrentSpan(Attr.outcome, error._tag)
      : Effect.void
  )

/** `Effect.fn` pipeable: annotates the span with the Poll id from the first argument. */
export const forPoll = <A, E, R>(
  self: Effect.Effect<A, E, R>,
  input: PollId | { readonly pollId: PollId }
): Effect.Effect<A, E, R> =>
  Effect.andThen(Effect.annotateCurrentSpan(Attr.pollId, typeof input === "number" ? input : input.pollId), self)

/** `Effect.fn` pipeable: annotates the span with the Presentation id from the first argument. */
export const forPresentation = <A, E, R>(
  self: Effect.Effect<A, E, R>,
  input: PresentationId | { readonly presentationId: PresentationId }
): Effect.Effect<A, E, R> =>
  Effect.andThen(
    Effect.annotateCurrentSpan(Attr.presentationId, typeof input === "number" ? input : input.presentationId),
    self
  )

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

/** A short, stable, non-reversible id for a Facilitator: the first 12 hex digits of the email's SHA-256. */
export const facilitatorId = (email: string): Effect.Effect<string, never, Digest.Digest> =>
  Effect.flatMap(Digest.Digest, (digest) =>
    Effect.map(digest.digestHex(Digest.sha256, encoder.encode(email.trim().toLowerCase())), (hex) => hex.slice(0, 12))
  )

/**
 * Runs an auth gate's check in an `Auth.<gate>` span. A rejection records
 * `workshop.auth.result/reason`, counts `workshop.auth.failures` and logs a
 * Warning, and comes back as none. A failure of the check itself (the Access
 * key set can't be fetched) is a fault: the span fails, an Error is logged,
 * and the request is still turned away, as before.
 */
export const authenticate = <S, E, R>(
  gate: AuthGate,
  check: Effect.Effect<Result.Result<S, AuthReason>, E, R>
): Effect.Effect<Option.Option<S>, never, R> =>
  Effect.gen(function* () {
    const result = yield* check
    if (result._tag === "Success") {
      yield* Effect.annotateCurrentSpan(Attr.authResult, "ok")
      return Option.some(result.success)
    }
    yield* rejected(gate, result.failure)
    return Option.none<S>()
  }).pipe(
    Effect.tapError((cause) =>
      Effect.logError("Authentication could not be checked", cause).pipe(
        Effect.annotateLogs({ [Attr.authGate]: gate, [Attr.authReason]: "unavailable" })
      )
    ),
    Effect.withSpan(`Auth.${gate}`, { attributes: { [Attr.authGate]: gate } }),
    Effect.catch(() => Effect.as(count(authFailures, { gate, reason: "unavailable" }), Option.none()))
  )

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

/**
 * What a Durable Object start did. Migrations record what they applied; the
 * object reports it on its first event, when an exporter exists.
 */
export class StartupReport extends Context.Service<
  StartupReport,
  { readonly migrations: Array<{ readonly table: string; readonly name: string }> }
>()("workshop/Telemetry/StartupReport") {}

/**
 * Runs a migrator in a `<service>.migrate` span with a `migrated` event per
 * applied migration, logs them, and adds them to the {@link StartupReport}
 * when there is one.
 */
export const migrate = <E, R>(
  service: string,
  table: string,
  migrator: Effect.Effect<ReadonlyArray<readonly [id: number, name: string]>, E, R>
): Effect.Effect<void, E, R> =>
  Effect.gen(function* () {
    const applied = yield* migrator
    yield* Effect.annotateCurrentSpan(Attr.migrationsApplied, applied.length)
    for (const [, name] of applied) {
      yield* event("migrated", { [Attr.migrationTable]: table, [Attr.migrationName]: name })
    }
    const report = yield* Effect.serviceOption(StartupReport)
    if (Option.isSome(report)) {
      report.value.migrations.push(...applied.map(([, name]) => ({ table, name })))
    }
    if (applied.length > 0) {
      yield* Effect.logInfo("Applied migrations").pipe(
        Effect.annotateLogs({ [Attr.migrationTable]: table, migrations: applied.map(([, name]) => name).join(",") })
      )
    }
  }).pipe(Effect.withSpan(`${service}.migrate`, { attributes: { [Attr.migrationTable]: table } }))

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const encoder = new TextEncoder()

let isolate: string | undefined

/** A random id for this isolate, made on first use: Workers can't generate random values at module load. */
function isolateId(): string {
  isolate ??= SecureRandom.uuidV4Unsafe()
  return isolate
}

const REDACTED_HEADERS: ReadonlyArray<string> = [
  "authorization",
  "cookie",
  "set-cookie",
  "x-api-key",
  CLOUDFLARE_ACCESS_JWT_HEADER,
  STAND_IN_FACILITATOR_HEADER
]

/**
 * Effect's defaults plus the Join Code link's `code`, the stand-in Facilitator
 * cookie name, and a live socket's `traceparent`, which the span's parent
 * already records.
 */
const REDACTED_URL_PARAMS: ReadonlyArray<string> = [
  "X-Amz-Signature",
  "X-Amz-Credential",
  "X-Amz-Security-Token",
  "AWSAccessKeyId",
  "Signature",
  "sig",
  "X-Goog-Signature",
  "code",
  STAND_IN_FACILITATOR_COOKIE,
  LIVE_TRACEPARENT_PARAM
]

/** Every server route's template, for span names: the HttpApi endpoints, the live sockets and the OTLP proxy. */
const routes = (() => {
  const router = FindMyWay.make<string>()
  HttpApi.reflect(Api, {
    onGroup: () => {},
    onEndpoint: ({ endpoint }) => {
      if (isPathInput(endpoint.path)) router.on(endpoint.method, endpoint.path, endpoint.path)
    }
  })
  for (const path of Object.values(LiveRoutes)) {
    router.on("GET", path, path)
  }
  for (const signal of ["traces", "logs", "metrics"]) {
    const path = `${OTLP_PROXY_PREFIX}/v1/${signal}` as const
    router.on("POST", path, path)
  }
  return router
})()

const rejected = Effect.fnUntraced(function* (gate: AuthGate, reason: AuthReason) {
  yield* Effect.annotateCurrentSpan({ [Attr.authResult]: "rejected", [Attr.authReason]: reason })
  yield* count(authFailures, { gate, reason })
  yield* Effect.logWarning("Authentication rejected").pipe(
    Effect.annotateLogs({ [Attr.authGate]: gate, [Attr.authReason]: reason })
  )
})

function isPathInput(path: string): path is FindMyWay.PathInput {
  return path.startsWith("/")
}
