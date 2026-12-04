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
import { ApiClient } from "./ApiClient.ts"
import { Attr, failureTag, withOutcome } from "./Spans.ts"

export class LiveStream extends Context.Service<
  LiveStream,
  {
    readonly participant: Stream.Stream<ParticipantSnapshot>
    /** Ends when the Poll is deleted. */
    readonly poll: (pollId: PollId) => Stream.Stream<ResultsSnapshot>
    /** Ends when the Presentation is deleted. */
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
          follow("poll", client.live.poll({ params: { pollId } }), {
            endWhen: Predicate.isTagged("PollNotFound")
          }),
        presentation: (presentationId) =>
          follow(
            "presentation",
            client.live.presentation({ params: { presentationId } }),
            { endWhen: Predicate.isTagged("PresentationNotFound") }
          )
      })
    })
  )
}

export interface Revisioned {
  readonly revision: number
}

/** A reconnect can replay snapshots older than the last one emitted. */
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

type LiveRole = "participant" | "poll" | "presentation"

const WARN_AFTER_ATTEMPTS = 3

const backoff = Schedule.min([
  Schedule.exponential("500 millis"),
  Schedule.spaced("15 seconds")
]).pipe(
  Schedule.jittered
)

/** A redeploy ends every stream cleanly. */
class LiveStreamEnded extends Data.TaggedError("LiveStreamEnded") {}

/**
 * A frozen tab or a sleeping laptop can kill a connection without an error,
 * and the client drops the server's keep-alive comments, so nothing would
 * notice: a page back in view reconnects instead.
 */
class LiveStreamResync extends Data.TaggedError("LiveStreamResync") {}

const RESYNC_AFTER_HIDDEN_MS = 5_000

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
