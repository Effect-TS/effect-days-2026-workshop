/**
 * The test harness: the real `ApiLayer`, with the Workshop room service on a
 * fresh in-memory SQLite database, called through typed HttpApi clients.
 *
 * Requests go through `HttpRouter.toWebHandler`, so routing, cookies,
 * encoding and decoding are the same as in the Durable Object. No port is
 * opened. Each client has its own cookie jar, so each one is a separate device.
 */
import { SqliteClient } from "@effect/sql-sqlite-node"
import {
  Api,
  CLOUDFLARE_ACCESS_JWT_HEADER,
  type LiveMessage,
  type ResultsSnapshot,
  LiveMessageJson,
  type ParticipantSnapshot,
  STAND_IN_FACILITATOR_HEADER
} from "@workshop/domain"
import { Clock, Context, Data, Effect, Layer, Redacted, Schema, Tracer } from "effect"
import { FetchHttpClient, HttpClient, HttpMiddleware, HttpRouter, HttpServer, HttpServerResponse } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { ApiLayer } from "../src/server/Api.ts"
import * as EmbedKeys from "../src/server/EmbedKeys.ts"
import * as FacilitatorIdentity from "../src/server/FacilitatorIdentity.ts"
import { LiveSockets } from "../src/server/LiveSockets.ts"
import { LiveUpdatesLayer } from "../src/server/LiveUpdates.ts"
import * as ParticipantIdentity from "../src/server/ParticipantIdentity.ts"
import * as HttpTracing from "../src/server/HttpTracing.ts"
import { WorkshopConfig } from "../src/server/WorkshopConfig.ts"
import * as WorkshopRoom from "../src/server/WorkshopRoom.ts"

export const FACILITATOR_EMAIL = "facilitator@example.com"
export const TEST_JOIN_CODE = "test-join-code"

export interface AppOptions {
  /** How the app identifies Facilitators. Defaults to the stand-in identity. */
  readonly identity?: Layer.Layer<FacilitatorIdentity.FacilitatorIdentity> | undefined
  /** Records every span the app starts here, as an exporting tracer would see them. */
  readonly spans?: Array<Tracer.NativeSpan> | undefined
  /** Changes how the app's Workshop room service behaves, to inject failures. */
  readonly room?: ((room: WorkshopRoom.WorkshopRoom["Service"]) => WorkshopRoom.WorkshopRoom["Service"]) | undefined
}

export interface ClientOptions {
  /** Signs every request in as this Facilitator through the stand-in identity header. */
  readonly facilitatorEmail?: string | undefined
  /** Sends this Cloudflare Access JWT on every request, as the Access edge does. */
  readonly accessJwt?: string | undefined
  /** Sends this Embed Key as a bearer token on every request, as an Embed does. */
  readonly embedKey?: string | undefined
}

/**
 * Starts a fresh app with an empty Workshop and returns factories for
 * independent clients.
 *
 * Every request runs with the test's clock, so `TestClock.adjust` moves the
 * app's time too.
 */
export const makeAppWith = Effect.fnUntraced(function* (appOptions?: AppOptions) {
  const clock = yield* Clock.Clock
  const sockets: Array<FakeSocket> = []
  const roomLayer =
    appOptions?.room === undefined
      ? WorkshopRoom.WorkshopRoomLayer
      : Layer.effect(WorkshopRoom.WorkshopRoom, Effect.map(WorkshopRoom.make, appOptions.room))
  const tracer = appOptions?.spans === undefined ? undefined : recordingTracer(appOptions.spans)
  const app = HttpRouter.toWebHandler(
    Layer.mergeAll(ApiLayer, LiveUpdatesLayer).pipe(
      Layer.provide([roomLayer, ParticipantIdentity.ParticipantIdentityLayer, EmbedKeys.EmbedKeysLayer]),
      Layer.provide(SqliteClient.layer({ filename: ":memory:" })),
      Layer.provide(appOptions?.identity ?? FacilitatorIdentity.StandInIdentityLayer),
      Layer.provide(TestConfigLayer),
      Layer.provide(fakeLiveSockets(sockets)),
      Layer.provide(HttpServer.layerServices),
      // The live broadcaster runs in the app's own fibers: give them the test's clock too.
      Layer.provide(Layer.succeed(Clock.Clock, clock)),
      Layer.provide(tracer === undefined ? Layer.empty : Layer.succeed(Tracer.Tracer, tracer))
    ),
    { disableLogger: true }
  )
  yield* Effect.addFinalizer(() => Effect.promise(app.dispose))
  // Server spans get the same names as in the Worker and the Durable Object.
  const baseContext = Context.make(Clock.Clock, clock).pipe(
    Context.add(HttpMiddleware.SpanNameGenerator, HttpTracing.serverSpanName)
  )
  const requestContext = tracer === undefined ? baseContext : Context.add(baseContext, Tracer.Tracer, tracer)
  const handle = (request: Request) => app.handler(request, requestContext)
  const fetchers = new WeakMap<ApiClient, typeof fetch>()

  /** Sends a raw request, for checking what a browser would see (headers, cookies). */
  const fetchRaw = (path: string, init?: RequestInit) =>
    Effect.promise(() => handle(new Request(new URL(path, "http://localhost"), init)))

  const makeClient = Effect.fnUntraced(function* (options?: ClientOptions) {
    const cookies = new Map<string, string>()

    const fetchFromApp: typeof fetch = async (input, init) => {
      const request = new Request(input, init)
      const cookieHeader = formatCookieHeader(cookies)
      if (cookieHeader !== undefined) {
        request.headers.set("cookie", cookieHeader)
      }
      if (options?.facilitatorEmail !== undefined) {
        request.headers.set(STAND_IN_FACILITATOR_HEADER, options.facilitatorEmail)
      }
      if (options?.accessJwt !== undefined) {
        request.headers.set(CLOUDFLARE_ACCESS_JWT_HEADER, options.accessJwt)
      }
      if (options?.embedKey !== undefined) {
        request.headers.set("authorization", `Bearer ${options.embedKey}`)
      }
      const response = await handle(request)
      applySetCookies(cookies, response.headers)
      return response
    }

    const httpClient = (yield* HttpClient.HttpClient.pipe(Effect.provide(FetchHttpClient.layer))).pipe(
      HttpClient.transformResponse(Effect.provideService(FetchHttpClient.Fetch, fetchFromApp))
    )
    const client = yield* HttpApiClient.makeWith(Api, { httpClient, baseUrl: "http://localhost" })
    fetchers.set(client, fetchFromApp)
    return client
  })

  /**
   * Opens a live WebSocket as `client` (same cookies and identity). Fails with
   * `SocketRefused` if the upgrade is refused. `messages` is everything the
   * socket has received so far, oldest first.
   */
  const openSocket = Effect.fnUntraced(function* (client: ApiClient, path: string) {
    const fetchFromApp = fetchers.get(client)!
    const response = yield* Effect.promise(() =>
      fetchFromApp(new URL(path, "http://localhost"), { headers: { upgrade: "websocket" } })
    )
    const id = response.headers.get(FAKE_SOCKET_HEADER)
    if (id === null) {
      return yield* new SocketRefused({ status: response.status })
    }
    const socket = sockets[Number(id)]!
    return {
      messages: Effect.sync(() => socket.messages.map((text) => Schema.decodeSync(LiveMessageJson)(text))),
      close: Effect.sync(() => {
        socket.open = false
      })
    }
  })

  return {
    /** A client with no identity: a stranger, or a Participant once it joins. */
    makeClient: makeClient(),
    /** A client signed in as a Facilitator. */
    makeFacilitatorClient: (email: string = FACILITATOR_EMAIL) => makeClient({ facilitatorEmail: email }),
    fetchRaw,
    openSocket,
    /** A client whose requests carry `jwt`, as if they came through Cloudflare Access. */
    makeAccessClient: (jwt: string) => makeClient({ accessJwt: jwt }),
    /** A client that sends `embedKey` as a bearer token, like an Embed controlling its Poll. */
    makeEmbedClient: (embedKey: string) => makeClient({ embedKey })
  }
})

/** {@link makeAppWith} with the stand-in Facilitator identity. */
export const makeApp = makeAppWith()

export type ApiClient = HttpApiClient.ForApi<typeof Api>

/** A new device that has joined with the Join Code. */
export const makeParticipant = Effect.fnUntraced(function* (makeClient: Effect.Effect<ApiClient>) {
  const client = yield* makeClient
  yield* client.participant.join({ payload: { joinCode: TEST_JOIN_CODE } })
  return client
})

/** A Participant snapshot's own Response as a plain object, or null. */
export const responseOf = (snapshot: ParticipantSnapshot) => {
  const response = snapshot.response
  if (response === null) return null
  return response.text === null
    ? { pollId: response.pollId, optionId: response.optionId }
    : { pollId: response.pollId, text: response.text }
}

/** A Word Cloud results snapshot's entries as plain objects. */
export const entriesOf = (results: ResultsSnapshot) =>
  results.entries.map((entry) => ({ text: entry.text, count: entry.count }))

/** Adds a Multiple Choice Poll to a fresh Presentation. */
export const addPoll = Effect.fnUntraced(function* (
  facilitator: ApiClient["facilitator"],
  question: string,
  options: ReadonlyArray<string>
) {
  const presentation = yield* facilitator.createPresentation({ payload: { title: `About: ${question}` } })
  return yield* facilitator.addMultipleChoicePoll({
    params: { presentationId: presentation.id },
    payload: { question, options }
  })
})

/** Every Poll's status, in Dashboard order. */
export const pollStatuses = (facilitator: ApiClient["facilitator"]) =>
  Effect.map(facilitator.listPresentations(), (presentations) =>
    presentations.flatMap((presentation) => presentation.polls.map((poll) => poll.status))
  )

export class SocketRefused extends Data.TaggedError("SocketRefused")<{ readonly status: number }> {}

export type { LiveMessage }

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const FAKE_SOCKET_HEADER = "x-test-socket"

interface FakeSocket {
  readonly tags: ReadonlyArray<string>
  readonly messages: Array<string>
  open: boolean
}

/**
 * Keeps sockets in memory, like the Durable Object's tagged hibernatable
 * sockets. Background work is forked into the app's scope, as `waitUntil`
 * keeps it running in the object.
 */
function fakeLiveSockets(sockets: Array<FakeSocket>) {
  return Layer.effect(
    LiveSockets,
    Effect.map(Effect.scope, (scope) =>
      LiveSockets.of({
        accept: Effect.fnUntraced(function* (tags, firstMessage) {
          const id = sockets.push({ tags, messages: [firstMessage], open: true }) - 1
          return HttpServerResponse.empty({ status: 204, headers: { [FAKE_SOCKET_HEADER]: String(id) } })
        }),
        withTag: Effect.fnUntraced(function* (tag) {
          return sockets
            .filter((socket) => socket.open && (tag === undefined || socket.tags.includes(tag)))
            .map((socket) => ({
              tags: socket.tags,
              send: (message: string) => Effect.sync(() => socket.messages.push(message))
            }))
        }),
        background: Effect.fnUntraced(function* (effect) {
          yield* Effect.forkIn(effect, scope)
        })
      })
    )
  )
}

/** A tracer that keeps every span it starts in `spans`, sampled, like an exporting tracer. */
function recordingTracer(spans: Array<Tracer.NativeSpan>): Tracer.Tracer {
  return Tracer.make({
    span: (options) => {
      const span = new Tracer.NativeSpan(options)
      spans.push(span)
      return span
    }
  })
}

const TestConfigLayer = Layer.succeed(
  WorkshopConfig,
  WorkshopConfig.of({
    joinCode: Redacted.make(TEST_JOIN_CODE),
    participantCookieKey: Redacted.make("test-participant-cookie-key")
  })
)

function applySetCookies(jar: Map<string, string>, headers: Headers): void {
  for (const header of headers.getSetCookie()) {
    const [pair, ...attrs] = header.split(";").map((part) => part.trim())
    if (!pair) continue
    const eq = pair.indexOf("=")
    if (eq === -1) continue
    const name = pair.slice(0, eq)
    const value = pair.slice(eq + 1)
    const expired = attrs.some((attr) => {
      const lower = attr.toLowerCase()
      return lower === "max-age=0" || lower.startsWith("expires=thu, 01 jan 1970")
    })
    if (expired || value === "") {
      jar.delete(name)
    } else {
      jar.set(name, value)
    }
  }
}

function formatCookieHeader(jar: Map<string, string>): string | undefined {
  if (jar.size === 0) return undefined
  return Array.from(jar.entries(), ([k, v]) => `${k}=${v}`).join("; ")
}
