/**
 * The test harness: the real `ApiLayer`, with the Workshop room service,
 * Embed Keys and the `LiveStreams` hub on a fresh in-memory SQLite database
 * (what `WorkshopObject` runs on Durable Object SQLite), called through typed
 * HttpApi clients, live SSE streams included.
 *
 * Requests go through `HttpRouter.toWebHandler`, so routing, cookies,
 * encoding and decoding are the same as in the Worker. No port is opened.
 * Each client has its own cookie jar, so each one is a separate device.
 */
import { SqliteClient } from "@effect/sql-sqlite-node"
import {
  Api,
  CLOUDFLARE_ACCESS_JWT_HEADER,
  type ParticipantSnapshot,
  type ResultsSnapshot,
  STAND_IN_FACILITATOR_HEADER
} from "@workshop/domain"
import {
  Clock,
  Context,
  Deferred,
  Effect,
  Fiber,
  Layer,
  Redacted,
  Stream,
  Tracer
} from "effect"
import { Digest } from "effect/crypto"
import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
  HttpMiddleware,
  HttpRouter,
  HttpServer
} from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { TestClock } from "effect/testing"
import { ApiLayer } from "../src/server/Api.ts"
import * as EmbedKeys from "../src/server/EmbedKeys.ts"
import * as FacilitatorIdentity from "../src/server/FacilitatorIdentity.ts"
import * as HttpTracing from "../src/server/HttpTracing.ts"
import { BATCH_WINDOW, LiveStreamsLayer } from "../src/server/LiveStreams.ts"
import * as ParticipantIdentity from "../src/server/ParticipantIdentity.ts"
import { WorkshopConfig } from "../src/server/WorkshopConfig.ts"
import * as WorkshopRoom from "../src/server/WorkshopRoom.ts"

export const FACILITATOR_EMAIL = "facilitator@example.com"
export const TEST_JOIN_CODE = "test-join-code"

export interface AppOptions {
  /** How the app identifies Facilitators. Defaults to the stand-in identity. */
  readonly identity?:
    | Layer.Layer<FacilitatorIdentity.FacilitatorIdentity>
    | undefined
  /** Records every span the app starts here, as an exporting tracer would see them. */
  readonly spans?: Array<Tracer.NativeSpan> | undefined
  /** Changes how the app's Workshop room service behaves, to inject failures. */
  readonly room?:
    | ((
      room: WorkshopRoom.WorkshopRoom["Service"]
    ) => WorkshopRoom.WorkshopRoom["Service"])
    | undefined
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
export const makeAppWith = Effect.fnUntraced(
  function*(appOptions?: AppOptions) {
    const clock = yield* Clock.Clock
    const roomLayer = appOptions?.room === undefined
      ? WorkshopRoom.WorkshopRoomLayer
      : Layer.effect(
        WorkshopRoom.WorkshopRoom,
        Effect.map(WorkshopRoom.make, appOptions.room)
      ).pipe(
        Layer.provide(Digest.layerWebCrypto)
      )
    const tracer = appOptions?.spans === undefined
      ? undefined
      : recordingTracer(appOptions.spans)

    const app = HttpRouter.toWebHandler(
      ApiLayer.pipe(
        Layer.provide([
          LiveStreamsLayer,
          ParticipantIdentity.ParticipantIdentityLayer,
          EmbedKeys.EmbedKeysLayer
        ]),
        Layer.provide(roomLayer),
        Layer.provide(SqliteClient.layer({ filename: ":memory:" })),
        Layer.provide(
          appOptions?.identity ?? FacilitatorIdentity.StandInIdentityLayer
        ),
        Layer.provide(TestConfigLayer),
        Layer.provide(HttpServer.layerServices),
        // The live hub flushes in the app's own fibers: give them the test's clock too.
        Layer.provide(Layer.succeed(Clock.Clock, clock)),
        Layer.provide(
          tracer === undefined
            ? Layer.empty
            : Layer.succeed(Tracer.Tracer, tracer)
        )
      ),
      { disableLogger: true }
    )
    yield* Effect.addFinalizer(() => Effect.promise(app.dispose))

    // Server spans get the same names as in the Worker and the Durable Object.
    const baseContext = Context.make(Clock.Clock, clock).pipe(
      Context.add(HttpMiddleware.SpanNameGenerator, HttpTracing.serverSpanName)
    )
    const requestContext = tracer === undefined
      ? baseContext
      : Context.add(baseContext, Tracer.Tracer, tracer)
    const handle = (request: Request) => app.handler(request, requestContext)

    /** Sends a raw request, for checking what a browser would see (headers, cookies). */
    const fetchRaw = (path: string, init?: RequestInit) =>
      Effect.promise(() =>
        handle(new Request(new URL(path, "http://localhost"), init))
      )

    /** An `HttpClient` to the app with its own cookie jar: one device. Relative URLs go to `http://localhost`. */
    const makeHttpClient = Effect.fnUntraced(
      function*(options?: ClientOptions) {
        const cookies = new Map<string, string>()

        const fetchFromApp: typeof fetch = async (input, init) => {
          const request = new Request(input, init)
          const cookieHeader = formatCookieHeader(cookies)
          if (cookieHeader !== undefined) {
            request.headers.set("cookie", cookieHeader)
          }

          if (options?.facilitatorEmail !== undefined) {
            request.headers.set(
              STAND_IN_FACILITATOR_HEADER,
              options.facilitatorEmail
            )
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

        return (yield* HttpClient.HttpClient.pipe(
          Effect.provide(FetchHttpClient.layer)
        )).pipe(
          HttpClient.transformResponse(
            Effect.provideService(FetchHttpClient.Fetch, fetchFromApp)
          ),
          HttpClient.mapRequestInput(
            HttpClientRequest.prependUrl("http://localhost")
          )
        )
      }
    )

    const makeClient = Effect.fnUntraced(function*(options?: ClientOptions) {
      const httpClient = yield* makeHttpClient(options)

      return yield* HttpApiClient.makeWith(Api, { httpClient })
    })

    return {
      /** A client with no identity: a stranger, or a Participant once it joins. */
      makeClient: makeClient(),
      /** A client signed in as a Facilitator. */
      makeFacilitatorClient: (email: string = FACILITATOR_EMAIL) =>
        makeClient({ facilitatorEmail: email }),
      fetchRaw,
      /** A client whose requests carry `jwt`, as if they came through Cloudflare Access. */
      makeAccessClient: (jwt: string) => makeClient({ accessJwt: jwt }),
      /** A client that sends `embedKey` as a bearer token, like an Embed controlling its Poll. */
      makeEmbedClient: (embedKey: string) => makeClient({ embedKey }),
      /** The `HttpClient` of a browser showing the web app: the app's `ApiClient` sends its own headers. */
      makeBrowserHttpClient: makeHttpClient()
    }
  }
)

/** {@link makeAppWith} with the stand-in Facilitator identity. */
export const makeApp = makeAppWith()

export type ApiClient = HttpApiClient.ForApi<typeof Api>

/** A new device that has joined with the Join Code. */
export const makeParticipant = Effect.fnUntraced(
  function*(makeClient: Effect.Effect<ApiClient>) {
    const client = yield* makeClient
    yield* client.participant.join({ payload: { joinCode: TEST_JOIN_CODE } })

    return client
  }
)

/** A Participant snapshot's own Response as a plain object, or null. */
export const responseOf = (snapshot: ParticipantSnapshot) => {
  const response = snapshot.response
  if (response === null) {
    return null
  }

  return response.text === null
    ? { pollId: response.pollId, optionId: response.optionId }
    : { pollId: response.pollId, text: response.text }
}

/** Why an `InvalidPoll` or `InvalidResponse` refused a call: its `reason`. */
export const reasonOf = (
  error: object
): unknown => ("reason" in error ? error.reason : undefined)

/** A Word Cloud results snapshot's entries as plain objects. */
export const entriesOf = (results: ResultsSnapshot) =>
  results.entries.map((entry) => ({ text: entry.text, count: entry.count }))

/** Adds a Multiple Choice Poll to a fresh Presentation. */
export const addPoll = Effect.fnUntraced(function*(
  facilitator: ApiClient["facilitator"],
  question: string,
  options: ReadonlyArray<string>
) {
  const presentation = yield* facilitator.createPresentation({
    payload: { title: `About: ${question}` }
  })
  return yield* facilitator.addMultipleChoicePoll({
    params: { presentationId: presentation.id },
    payload: { question, options }
  })
})

/** Every Poll's status, in Dashboard order. */
export const pollStatuses = (facilitator: ApiClient["facilitator"]) =>
  Effect.map(
    facilitator.listPresentations(),
    (presentations) =>
      presentations.flatMap((presentation) =>
        presentation.polls.map((poll) => poll.status)
      )
  )

/**
 * Follows a live stream as a browser page would: opens it (failing as the
 * endpoint does, e.g. `Unauthorized` or `PollNotFound`), keeps reading it in
 * the background until `close` or the end of the test, and waits for its
 * first snapshot. `messages` is everything it has received so far, oldest first.
 */
export const follow = Effect.fnUntraced(
  function*<A, E, E2>(open: Effect.Effect<Stream.Stream<A, E>, E2>) {
    const stream = yield* open
    const messages: Array<A> = []
    const first = yield* Deferred.make<void>()
    const fiber = yield* Stream.runForEach(stream, (message) =>
      Effect.andThen(
        Effect.sync(() => messages.push(message)),
        Deferred.succeed(first, undefined)
      )).pipe(Effect.forkScoped)
    yield* Deferred.await(first)

    return {
      messages: Effect.sync((): ReadonlyArray<A> => [...messages]),
      close: Effect.andThen(Fiber.interrupt(fiber), delivered)
    }
  }
)

/**
 * Lets streamed bytes cross the in-process `fetch` boundary. Live messages
 * travel through web streams, which settle on the real event loop, not on
 * the test clock.
 */
export const delivered = Effect.promise(() =>
  new Promise<void>((resolve) => setTimeout(resolve, 20))
)

/** Lets the hub see the change, runs one batch window, and waits for the pushed snapshots to arrive. */
export const settle = Effect.gen(function*() {
  yield* Effect.yieldNow
  yield* TestClock.adjust(BATCH_WINDOW)
  yield* delivered
})

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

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
    if (!pair) {
      continue
    }

    const eq = pair.indexOf("=")
    if (eq === -1) {
      continue
    }

    const name = pair.slice(0, eq)
    const value = pair.slice(eq + 1)
    const expired = attrs.some((attr) => {
      const lower = attr.toLowerCase()
      return lower === "max-age=0" ||
        lower.startsWith("expires=thu, 01 jan 1970")
    })

    if (expired || value === "") {
      jar.delete(name)
    } else {
      jar.set(name, value)
    }
  }
}

function formatCookieHeader(jar: Map<string, string>): string | undefined {
  if (jar.size === 0) {
    return undefined
  }

  return globalThis.Array.from(jar.entries(), ([k, v]) => `${k}=${v}`).join(
    "; "
  )
}
