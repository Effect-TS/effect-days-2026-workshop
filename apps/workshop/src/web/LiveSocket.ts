/**
 * The browser side of live updates: one WebSocket per page that keeps itself
 * connected and emits every snapshot the Durable Object pushes.
 *
 * - Reconnects with jittered exponential backoff after any drop (a redeploy
 *   drops every socket), and straight away when the browser comes back
 *   online or the tab becomes visible.
 * - Sends `LIVE_PING` every 20 seconds; with no `LIVE_PONG` within 10
 *   seconds the socket counts as dead and is replaced.
 *
 * Callers keep the snapshot with the highest revision (`isNewer`), because
 * after a reconnect a snapshot can arrive older than one fetched over HTTP.
 *
 * Tracing: each connection attempt is a `web.LiveSocket.connect` span whose
 * `traceparent` goes on the upgrade URL (`new WebSocket` can't set headers),
 * so the server's upgrade continues the trace. Each snapshot is a short
 * `web.LiveSocket.received` span linked to the server span that sent it.
 * Pings and pongs are never traced. Reconnects count in
 * `workshop.web.live.reconnects`, by role.
 */
import { LIVE_PING, LIVE_PONG, type LiveMessage, LiveMessageJson } from "@workshop/domain"
import { Clock, Context, Effect, Exit, Layer, Metric, Option, Queue, Schema, Stream, type Tracer } from "effect"
import { Headers, HttpTraceContext } from "effect/http"
import { Attr } from "./Spans.ts"

export class LiveSocket extends Context.Service<
  LiveSocket,
  {
    /** Every snapshot pushed down the live socket at `path`, across reconnects. Never ends. */
    readonly connect: (path: string) => Stream.Stream<LiveMessage>
  }
>()("workshop/LiveSocket") {}

export const LiveSocketLayer = Layer.succeed(
  LiveSocket,
  LiveSocket.of({
    connect: (path) =>
      Stream.callback<LiveMessage>((queue) =>
        Effect.acquireRelease(
          Effect.map(makeTelemetry(path), (telemetry) =>
            openReconnecting(path, (message) => Queue.offerUnsafe(queue, message), telemetry)
          ),
          (connection) => Effect.sync(() => connection.stop())
        )
      )
  })
)

/** What `pick` finds in each message pushed down the live socket at `path`, skipping the rest. */
export const snapshots = <A>(
  path: string,
  pick: (message: LiveMessage) => A | undefined
): Stream.Stream<A, never, LiveSocket> =>
  Stream.unwrap(
    Effect.gen(function* () {
      const live = yield* LiveSocket
      return live.connect(path)
    })
  ).pipe(
    Stream.map(pick),
    Stream.filter((snapshot): snapshot is A => snapshot !== undefined)
  )

/** True when `next` should replace `current`: there's nothing yet, or it has a higher revision. */
export function isNewer<A extends { readonly revision: number }>(next: A, current: A | null | undefined): boolean {
  return current === null || current === undefined || next.revision > current.revision
}

/** The newer of two snapshots by revision. */
export function newest<A extends { readonly revision: number }>(
  a: A | null | undefined,
  b: A | null | undefined
): A | null {
  if (a === null || a === undefined) return b ?? null
  if (b === null || b === undefined) return a
  return b.revision > a.revision ? b : a
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const PING_INTERVAL_MS = 20_000
const PONG_TIMEOUT_MS = 10_000
const MIN_BACKOFF_MS = 500
const MAX_BACKOFF_MS = 15_000
/** From this many drops in a row without the socket opening, each reconnect logs a warning. */
const WARN_AFTER_ATTEMPTS = 3

const decode = Schema.decodeOption(LiveMessageJson)

/** "Full jitter": a random delay up to an exponentially growing cap. */
function backoffDelay(attempt: number): number {
  const cap = Math.min(MAX_BACKOFF_MS, MIN_BACKOFF_MS * 2 ** attempt)
  return MIN_BACKOFF_MS / 2 + Math.random() * cap
}

function openReconnecting(
  path: string,
  onMessage: (message: LiveMessage) => void,
  telemetry: LiveTelemetry
): { stop: () => void } {
  const url = new URL(path, location.href)
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:"

  let socket: WebSocket | undefined
  let stopped = false
  let attempt = 0
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let pingTimer: ReturnType<typeof setInterval> | undefined
  let pongTimer: ReturnType<typeof setTimeout> | undefined

  const clearTimers = () => {
    clearTimeout(retryTimer)
    clearInterval(pingTimer)
    clearTimeout(pongTimer)
  }

  const connect = () => {
    clearTimers()
    if (stopped) return
    const connecting = telemetry.connecting(attempt)
    url.searchParams.set("traceparent", connecting.traceparent)
    const current = new WebSocket(url)
    socket = current

    const replace = () => {
      connecting.end(false)
      if (socket !== current) return
      socket = undefined
      current.close()
      clearTimers()
      if (stopped) return
      retryTimer = setTimeout(connect, backoffDelay(attempt++))
      telemetry.reconnecting(attempt)
    }

    current.addEventListener("open", () => {
      connecting.end(true)
      attempt = 0
      pingTimer = setInterval(() => {
        current.send(LIVE_PING)
        pongTimer ??= setTimeout(replace, PONG_TIMEOUT_MS)
      }, PING_INTERVAL_MS)
    })
    current.addEventListener("message", (event) => {
      if (event.data === LIVE_PONG) {
        clearTimeout(pongTimer)
        pongTimer = undefined
        return
      }
      if (typeof event.data === "string") {
        const message = decode(event.data)
        if (Option.isSome(message)) {
          telemetry.received(message.value, () => onMessage(message.value))
        } else {
          telemetry.undecodable(event.data.length)
        }
      }
    })
    current.addEventListener("close", replace)
    current.addEventListener("error", replace)
  }

  /** Coming back online or to the tab: reconnect now instead of waiting out the backoff. */
  const reconnectNow = () => {
    if (stopped || document.visibilityState === "hidden") return
    if (socket === undefined || socket.readyState === WebSocket.CLOSED || socket.readyState === WebSocket.CLOSING) {
      attempt = 0
      connect()
    }
  }

  window.addEventListener("online", reconnectNow)
  document.addEventListener("visibilitychange", reconnectNow)
  connect()

  return {
    stop: () => {
      stopped = true
      clearTimers()
      window.removeEventListener("online", reconnectNow)
      document.removeEventListener("visibilitychange", reconnectNow)
      socket?.close()
      socket = undefined
    }
  }
}

/** What a live socket reports, run with the services of the page that opened it. */
interface LiveTelemetry {
  /** Starts the span for one connection attempt. `end` is idempotent. */
  readonly connecting: (attempt: number) => { readonly traceparent: string; readonly end: (opened: boolean) => void }
  /** Runs `deliver` inside a `web.LiveSocket.received` span linked to the server's span. */
  readonly received: (message: LiveMessage, deliver: () => void) => void
  /** A message that didn't decode. Only its length is logged, since it can hold Word Cloud text. */
  readonly undecodable: (length: number) => void
  /** A reconnect was scheduled after `attempt` drops in a row. */
  readonly reconnecting: (attempt: number) => void
}

const reconnects = Metric.counter("workshop.web.live.reconnects", {
  description: "Live socket reconnects scheduled after a drop",
  incremental: true
})

const makeTelemetry = (path: string): Effect.Effect<LiveTelemetry> =>
  Effect.gen(function* () {
    const services = yield* Effect.context()
    const clock = yield* Clock.Clock
    const runSync = Effect.runSyncWith(services)
    const runFork = Effect.runForkWith(services)
    const role = roleOf(path)
    const roleReconnects = Metric.withAttributes(reconnects, { [Attr.liveRole]: role })
    return {
      connecting: (attempt) => {
        const span = runSync(
          Effect.makeSpan("web.LiveSocket.connect", {
            root: true,
            attributes: { [Attr.liveRole]: role, "workshop.live.attempt": attempt }
          })
        )
        let ended = false
        return {
          traceparent: HttpTraceContext.toHeaders(span).traceparent!,
          end: (opened) => {
            if (ended) return
            ended = true
            span.attribute(Attr.outcome, opened ? "open" : "failed")
            span.end(clock.currentTimeNanosUnsafe(), opened ? Exit.void : Exit.fail("closed before opening"))
          }
        }
      },
      received: (message, deliver) =>
        runSync(
          Effect.sync(deliver).pipe(
            Effect.withSpan("web.LiveSocket.received", {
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
      undecodable: (length) => {
        runFork(
          Effect.logWarning("Dropped a live message that didn't decode").pipe(
            Effect.annotateLogs({ [Attr.liveRole]: role, "workshop.live.message.length": length })
          )
        )
      },
      reconnecting: (attempt) => {
        runFork(
          Effect.gen(function* () {
            yield* Metric.update(roleReconnects, 1)
            if (attempt >= WARN_AFTER_ATTEMPTS) {
              yield* Effect.logWarning("Live socket still reconnecting").pipe(
                Effect.annotateLogs({ [Attr.liveRole]: role, "workshop.live.attempt": attempt })
              )
            }
          })
        )
      }
    }
  })

/** `workshop.live.role`, as the server names it: the live path's role segment. */
function roleOf(path: string): string {
  if (path.startsWith("/api/live/polls/")) return "poll"
  if (path.startsWith("/api/live/presentations/")) return "presentation"
  return "participant"
}

/** A link to the server span that sent a message, from its W3C `traceparent`. */
function senderLinks(traceparent: string | undefined): ReadonlyArray<Tracer.SpanLink> {
  if (traceparent === undefined) return []
  return Option.match(HttpTraceContext.w3c(Headers.fromInput({ traceparent })), {
    onNone: () => [],
    onSome: (span) => [{ span, attributes: { "workshop.link": "live.sent" } }]
  })
}
