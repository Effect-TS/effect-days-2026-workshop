/**
 * The browser side of live updates: one Server-Sent Events stream per live
 * resource (a Poll's results, a Presentation, this Participant), read through the typed `HttpApiClient` (`client.live.*`), that keeps itself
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
 * The stream queries (`LiveResults`, `LivePresenter`, `LiveParticipant`)
 * start from a snapshot fetched over HTTP and follow with {@link following},
 * which drops a snapshot no newer than the last: after a reconnect one can
 * arrive older than the one fetched.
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
import {
  Clock,
  Context,
  Data,
  Effect,
  Layer,
  Metric,
  Option,
  Predicate,
  Schedule,
  Stream,
  type Tracer
} from "effect"
import { Headers, HttpTraceContext } from "effect/http"
import { ApiClient } from "../../api/services/ApiClient.ts"
import { Attr, failureTag, withOutcome } from "../../telemetry/Spans.ts"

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
    readonly presentation: (
      presentationId: PresentationId
    ) => Stream.Stream<PresenterSnapshot>
  }
>()("workshop/LiveStream") {
  static readonly layer = Layer.effect(
    LiveStream,
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return LiveStream.of({
        participant: follow("participant", client.live.participant(), {
          endWhen: Predicate.isTagged("Unauthorized")
        }),
        poll: (pollId) =>
          follow("poll", client.live.poll({ params: { pollId } })),
        presentation: (presentationId) =>
          follow(
            "presentation",
            client.live.presentation({ params: { presentationId } })
          )
      })
    })
  )
}

/** A snapshot that carries the Workshop revision it was taken at. */
export interface Revisioned {
  readonly revision: number
}

/** `first`, then each snapshot of `live` newer than the last one emitted: a reconnect can replay older ones. */
export const following = <A extends Revisioned>(
  first: A,
  live: Stream.Stream<A>
): Stream.Stream<A> =>
  Stream.make(first).pipe(
    Stream.concat(
      live.pipe(
        Stream.mapAccum(
          () => first.revision,
          (revision, snapshot) => (snapshot.revision > revision
            ? [snapshot.revision, [snapshot]]
            : [revision, []])
        )
      )
    )
  )

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

type LiveRole = "participant" | "poll" | "presentation"

/** From this many drops in a row without a snapshot, each reconnect logs a warning. */
const WARN_AFTER_ATTEMPTS = 3

/** "Full jitter" exponential backoff from half a second, capped at 15 seconds. */
const backoff = Schedule.min([
  Schedule.exponential("500 millis"),
  Schedule.spaced("15 seconds")
]).pipe(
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
const resyncOnReturn: Effect.Effect<never, LiveStreamResync> = Clock.clockWith((
  clock
) =>
  Effect.callback<never, LiveStreamResync>((resume) => {
    if (typeof document === "undefined") {
      return
    }

    const now = () => clock.currentTimeMillisUnsafe()
    let maybeHiddenSince = document.visibilityState === "hidden"
      ? Option.some(now())
      : Option.none<number>()
    const onChange = () => {
      if (document.visibilityState === "hidden") {
        maybeHiddenSince = Option.orElse(maybeHiddenSince, () =>
          Option.some(now()))
        return
      }

      const maybeWasHidden = maybeHiddenSince
      maybeHiddenSince = Option.none()

      if (
        Option.exists(
          maybeWasHidden,
          (hiddenSince) =>
            now() - hiddenSince >= RESYNC_AFTER_HIDDEN_MS
        )
      ) {
        document.removeEventListener("visibilitychange", onChange)
        resume(Effect.fail(new LiveStreamResync()))
      }
    }

    document.addEventListener("visibilitychange", onChange)

    return Effect.sync(() =>
      document.removeEventListener("visibilitychange", onChange)
    )
  })
)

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
          attributes: {
            [Attr.liveRole]: role,
            "workshop.live.attempt": attempt
          }
        })
      )
    )
    const reconnecting = Effect.fnUntraced(function*(error: unknown) {
      attempt++
      yield* Metric.update(
        Metric.withAttributes(reconnects, { [Attr.liveRole]: role }),
        1
      )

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
function senderLinks(
  traceparent: string | undefined
): ReadonlyArray<Tracer.SpanLink> {
  return Option.fromUndefinedOr(traceparent).pipe(
    Option.flatMap((traceparent) =>
      HttpTraceContext.w3c(Headers.fromInput({ traceparent }))
    ),
    Option.match({
      onNone: () => [],
      onSome: (span) => [{ span, attributes: { "workshop.link": "live.sent" } }]
    })
  )
}
