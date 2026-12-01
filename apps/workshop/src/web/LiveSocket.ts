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
 */
import { LIVE_PING, LIVE_PONG, type LiveMessage, LiveMessageJson } from "@workshop/domain"
import { Context, Effect, Layer, Option, Queue, Schema, Stream } from "effect"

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
          Effect.sync(() => openReconnecting(path, (message) => Queue.offerUnsafe(queue, message))),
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

const decode = Schema.decodeOption(LiveMessageJson)

/** "Full jitter": a random delay up to an exponentially growing cap. */
function backoffDelay(attempt: number): number {
  const cap = Math.min(MAX_BACKOFF_MS, MIN_BACKOFF_MS * 2 ** attempt)
  return MIN_BACKOFF_MS / 2 + Math.random() * cap
}

function openReconnecting(path: string, onMessage: (message: LiveMessage) => void): { stop: () => void } {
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
    const current = new WebSocket(url)
    socket = current

    const replace = () => {
      if (socket !== current) return
      socket = undefined
      current.close()
      clearTimers()
      if (stopped) return
      retryTimer = setTimeout(connect, backoffDelay(attempt++))
    }

    current.addEventListener("open", () => {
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
        Option.map(decode(event.data), onMessage)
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
