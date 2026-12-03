/**
 * The browser side of live updates: one Server-Sent Events stream per page,
 * read through the typed `HttpApiClient` (`client.live.*`), that keeps itself
 * connected and emits every snapshot the server pushes.
 *
 * A stream is an ordinary `fetch`, so it carries the same cookies and headers
 * (`traceparent`, the stand-in Facilitator header) as every other request.
 * The server sends a keep-alive comment while it's quiet, so an idle stream
 * stays open without pings.
 *
 * A connection can also die without any error reaching the page: a hidden
 * tab that the browser froze or throttled, a laptop that slept, a network
 * change. The keep-alive comments never reach this code (the client drops
 * them), so such a stream would wait forever. Instead, a page that comes back
 * into view after `RESYNC_AFTER_HIDDEN_MS` hidden drops its streams and reconnects:
 * each new connection starts with the current snapshot.
 *
 * After any drop (a redeploy ends every stream, a network error, a refusal)
 * it reconnects with jittered exponential backoff, reset by the first
 * snapshot of the new connection. The one exception: a Participant's stream
 * that is refused as `Unauthorized` (the Join Code changed, or the cookie
 * expired) ends, since reconnecting can't help until they join again.
 *
 * Callers keep the snapshot with the highest revision (`isNewer`), because
 * after a reconnect a snapshot can arrive older than one fetched over HTTP.
 *
 * Tracing: each connection attempt is a root `web.LiveStream.connect` span;
 * its request's client span sends the `traceparent` header, so the server
 * continues the trace. Each snapshot is a short `web.LiveStream.received`
 * span linked to the server span that pushed it. Reconnects count in
 * `workshop.web.live.reconnects`, by role.
 */
import type {
  LiveMessage,
  ParticipantSnapshot,
  PollId,
  PresentationId,
  PresenterSnapshot,
  ResultsSnapshot
} from "@workshop/domain"
import { Context, Data, Effect, Layer, Metric, Option, Predicate, Schedule, Stream, type Tracer } from "effect"
import { Headers, HttpTraceContext } from "effect/http"
import { makeApiClient } from "./ApiClient.ts"
import { Attr, failureTag, withOutcome } from "./Spans.ts"

export class LiveStream extends Context.Service<
  LiveStream,
  {
    /**
     * This Participant's snapshots, across reconnects. Ends when the server
     * refuses the Participant (the Join Code changed, or the cookie expired).
     */
    readonly participant: Stream.Stream<ParticipantSnapshot>
    /** A Poll's results, across reconnects. Never ends. */
    readonly poll: (pollId: PollId) => Stream.Stream<ResultsSnapshot>
    /** A Presentation's Presenter snapshots, across reconnects. Never ends. */
    readonly presentation: (presentationId: PresentationId) => Stream.Stream<PresenterSnapshot>
  }
>()("workshop/LiveStream") {}

export const LiveStreamLayer = Layer.effect(
  LiveStream,
  Effect.gen(function* () {
    const client = yield* makeApiClient

    return LiveStream.of({
      participant: follow("participant", client.live.participant(), { endWhen: Predicate.isTagged("Unauthorized") }),
      poll: (pollId) => follow("poll", client.live.poll({ params: { pollId } })),
      presentation: (presentationId) => follow("presentation", client.live.presentation({ params: { presentationId } }))
    })
  })
)

/** {@link LiveStream.participant}, from the page's `LiveStream`. */
export const participantSnapshots: Stream.Stream<ParticipantSnapshot, never, LiveStream> = Stream.unwrap(
  Effect.map(Effect.service(LiveStream), (live) => live.participant)
)

/** {@link LiveStream.poll}, from the page's `LiveStream`. */
export const pollSnapshots = (pollId: PollId): Stream.Stream<ResultsSnapshot, never, LiveStream> =>
  Stream.unwrap(Effect.map(Effect.service(LiveStream), (live) => live.poll(pollId)))

/** {@link LiveStream.presentation}, from the page's `LiveStream`. */
export const presenterSnapshots = (
  presentationId: PresentationId
): Stream.Stream<PresenterSnapshot, never, LiveStream> =>
  Stream.unwrap(Effect.map(Effect.service(LiveStream), (live) => live.presentation(presentationId)))

/** A snapshot that carries the Workshop revision it was taken at. */
export interface Revisioned {
  readonly revision: number
}

/** True when `next` should replace `maybeCurrent`: there's nothing yet, or it has a higher revision. */
export function isNewer<A extends Revisioned>(next: A, maybeCurrent: Option.Option<A>): boolean {
  return Option.match(maybeCurrent, {
    onNone: () => true,
    onSome: (current) => next.revision > current.revision
  })
}

/** The newer of two snapshots by revision, or none when neither is there. */
export function newest<A extends Revisioned>(maybeA: Option.Option<A>, maybeB: Option.Option<A>): Option.Option<A> {
  return Option.match(maybeA, {
    onNone: () => maybeB,
    onSome: (a) => Option.some(newerOf(a, maybeB))
  })
}

/** `snapshot`, unless `maybeOther` holds one with a higher revision. */
export function newerOf<A extends Revisioned>(snapshot: A, maybeOther: Option.Option<A>): A {
  return maybeOther.pipe(
    Option.filter((other) => other.revision > snapshot.revision),
    Option.getOrElse(() => snapshot)
  )
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

type LiveRole = "participant" | "poll" | "presentation"

/** From this many drops in a row without a snapshot, each reconnect logs a warning. */
const WARN_AFTER_ATTEMPTS = 3

/** "Full jitter" exponential backoff from half a second, capped at 15 seconds. */
const backoff = Schedule.min([Schedule.exponential("500 millis"), Schedule.spaced("15 seconds")]).pipe(
  Schedule.jittered
)

/** The server ended the stream cleanly (a redeploy): reconnect like after any other drop. */
class LiveStreamEnded extends Data.TaggedError("LiveStreamEnded") {}

/** The page came back into view after a while hidden: the connection may have died silently, so reconnect. */
class LiveStreamResync extends Data.TaggedError("LiveStreamResync") {}

/** How long a page must stay hidden before coming back into view reconnects its streams. */
const RESYNC_AFTER_HIDDEN_MS = 5_000

/**
 * Fails with `LiveStreamResync` once the page is visible again after being
 * hidden for at least `RESYNC_AFTER_HIDDEN_MS`. Never completes outside a browser.
 */
const resyncOnReturn: Effect.Effect<never, LiveStreamResync> = Effect.callback<never, LiveStreamResync>((resume) => {
  if (typeof document === "undefined") {
    return
  }

  let hiddenSince = document.visibilityState === "hidden" ? Date.now() : null
  const onChange = () => {
    if (document.visibilityState === "hidden") {
      hiddenSince ??= Date.now()
      return
    }

    const wasHidden = hiddenSince
    hiddenSince = null

    if (wasHidden !== null && Date.now() - wasHidden >= RESYNC_AFTER_HIDDEN_MS) {
      document.removeEventListener("visibilitychange", onChange)
      resume(Effect.fail(new LiveStreamResync()))
    }
  }

  document.addEventListener("visibilitychange", onChange)

  return Effect.sync(() => document.removeEventListener("visibilitychange", onChange))
})

const reconnects = Metric.counter("workshop.web.live.reconnects", {
  description: "Live stream reconnects scheduled after a drop",
  incremental: true
})

/** Every snapshot `open` streams, reconnecting after each drop, unless the failure matches `endWhen`. */
function follow<M extends LiveMessage, E, E2>(
  role: LiveRole,
  open: Effect.Effect<Stream.Stream<M, E>, E2>,
  options?: { readonly endWhen?: (error: unknown) => boolean }
): Stream.Stream<M["snapshot"]> {
  const endWhen = options?.endWhen ?? (() => false)

  return Stream.suspend(() => {
    let attempt = 0
    const connect = Effect.suspend(() =>
      open.pipe(
        withOutcome,
        Effect.withSpan("web.LiveStream.connect", {
          root: true,
          attributes: { [Attr.liveRole]: role, "workshop.live.attempt": attempt }
        })
      )
    )
    const reconnecting = Effect.fnUntraced(function* (error: unknown) {
      attempt++
      yield* Metric.update(Metric.withAttributes(reconnects, { [Attr.liveRole]: role }), 1)

      if (attempt >= WARN_AFTER_ATTEMPTS) {
        yield* Effect.logWarning("Live stream still reconnecting").pipe(
          Effect.annotateLogs({
            [Attr.liveRole]: role,
            "workshop.live.attempt": attempt,
            [Attr.outcome]: failureTag(error)
          })
        )
      }
    })

    return Stream.unwrap(connect).pipe(
      Stream.tap((message) =>
        Effect.sync(() => {
          attempt = 0
        }).pipe(
          Effect.withSpan("web.LiveStream.received", {
            root: true,
            attributes: {
              [Attr.liveRole]: role,
              [Attr.revision]: message.snapshot.revision,
              "workshop.live.message": message._tag
            },
            links: senderLinks(message.traceparent)
          })
        )
      ),
      Stream.concat(Stream.fail(new LiveStreamEnded())),
      Stream.interruptWhen(resyncOnReturn),
      Stream.catchIf(endWhen, () => Stream.empty),
      Stream.tapError(reconnecting),
      Stream.retry(backoff),
      // The backoff never gives up, so this only types away the last failure.
      Stream.orDie,
      Stream.map((message) => message.snapshot)
    )
  })
}

/** A link to the server span that pushed a message, from its W3C `traceparent`. */
function senderLinks(traceparent: string | undefined): ReadonlyArray<Tracer.SpanLink> {
  if (traceparent === undefined) {
    return []
  }

  return Option.match(HttpTraceContext.w3c(Headers.fromInput({ traceparent })), {
    onNone: () => [],
    onSome: (span) => [{ span, attributes: { "workshop.link": "live.sent" } }]
  })
}
