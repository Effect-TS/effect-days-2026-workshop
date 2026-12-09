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
  ConfigProvider,
  Context,
  Deferred,
  Effect,
  Fiber,
  Layer,
  Redacted,
  Stream,
  Tracer
} from "effect"
import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
  HttpMiddleware,
  HttpRouter,
  HttpServer
} from "effect/http"
import { HttpApiClient } from "effect/http-api"
import type { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { WorkflowEngine } from "effect/workflow"
import { ApiLayer } from "../src/server/Api.ts"
import * as FacilitatorIdentity from "../src/server/FacilitatorIdentity.ts"
import { serverSpanName } from "../src/server/HttpTracing.ts"
import { BATCH_WINDOW, LiveUpdatesLayer } from "../src/server/LiveUpdates.ts"
import * as ParticipantIdentity from "../src/server/ParticipantIdentity.ts"
import * as PollTimer from "../src/server/PollTimer.ts"
import * as PresenterTokens from "../src/server/PresenterTokens.ts"
import * as ResultsSink from "../src/server/ResultsSink.ts"
import * as TimedPoll from "../src/server/TimedPoll.ts"
import { TimedPollsLayer } from "../src/server/TimedPolls.ts"
import { WorkshopConfig } from "../src/server/WorkshopConfig.ts"
import * as WorkshopRoom from "../src/server/WorkshopRoom.ts"

export const FACILITATOR_EMAIL = "facilitator@example.com"
export const TEST_JOIN_CODE = "test-join-code"

export interface AppOptions {
  readonly identity?:
    | Layer.Layer<FacilitatorIdentity.FacilitatorIdentity>
    | undefined
  readonly spans?: Array<Tracer.NativeSpan> | undefined
  readonly room?:
    | ((
      room: WorkshopRoom.WorkshopRoom["Service"]
    ) => WorkshopRoom.WorkshopRoom["Service"])
    | undefined
  /** Serve the dev routes, as `alchemy dev` does. */
  readonly dev?: boolean | undefined
  /** Where Timed Polls deliver their results; `layerLogger` by default. */
  readonly resultsSink?: Layer.Layer<ResultsSink.ResultsSink> | undefined
  /**
   * The engine Timed Polls run on; `WorkflowEngine.layerMemory` by default.
   * It sits inside the layer `evict` rebuilds, over the app's SQLite.
   */
  readonly workflowEngine?:
    | Layer.Layer<WorkflowEngine.WorkflowEngine, never, SqlClient.SqlClient>
    | undefined
}

export interface ClientOptions {
  readonly facilitatorEmail?: string | undefined
  readonly accessJwt?: string | undefined
  readonly presenterToken?: string | undefined
}

export const makeAppWith = Effect.fnUntraced(
  function*(appOptions?: AppOptions) {
    const clock = yield* Clock.Clock
    const roomLayer = appOptions?.room === undefined
      ? WorkshopRoom.WorkshopRoomLayer
      : Layer.effect(
        WorkshopRoom.WorkshopRoom,
        Effect.gen(function*() {
          return appOptions.room!(yield* WorkshopRoom.WorkshopRoom)
        })
      ).pipe(Layer.provide(WorkshopRoom.WorkshopRoomLayer))
    const tracer = appOptions?.spans === undefined
      ? undefined
      : recordingTracer(appOptions.spans)

    const app = HttpRouter.toWebHandler(
      ApiLayer.pipe(
        Layer.provide([
          LiveUpdatesLayer,
          ParticipantIdentity.ParticipantIdentityLayer,
          PresenterTokens.PresenterTokensLayer,
          TimedPollsLayer(
            Layer.merge(PollTimer.layer, TimedPoll.layer).pipe(
              Layer.provide(
                appOptions?.workflowEngine ?? WorkflowEngine.layerMemory
              )
            )
          ).pipe(
            Layer.provide(appOptions?.resultsSink ?? ResultsSink.layerLogger)
          )
        ]),
        Layer.provide(roomLayer),
        Layer.provide(SqliteClient.layer({ filename: ":memory:" })),
        Layer.provide(
          appOptions?.identity ?? FacilitatorIdentity.StandInIdentityLayer
        ),
        Layer.provide(TestConfigLayer),
        // `alchemy dev` sets ALCHEMY_DEV, which turns the dev routes on.
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromUnknown({
              ALCHEMY_DEV: appOptions?.dev ?? false
            })
          )
        ),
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

    const baseContext = Context.make(Clock.Clock, clock).pipe(
      Context.add(HttpMiddleware.SpanNameGenerator, serverSpanName)
    )
    const requestContext = tracer === undefined
      ? baseContext
      : Context.add(baseContext, Tracer.Tracer, tracer)
    const handle = (request: Request) => app.handler(request, requestContext)

    /** Like the browser's `fetch`, against the app. */
    const fetchApp: typeof fetch = (input, init) =>
      handle(
        new Request(
          typeof input === "string"
            ? new URL(input, "http://localhost")
            : input,
          init
        )
      )

    const fetchRaw = (path: string, init?: RequestInit) =>
      Effect.promise(() =>
        handle(new Request(new URL(path, "http://localhost"), init))
      )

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

          if (options?.presenterToken !== undefined) {
            request.headers.set(
              "authorization",
              `Bearer ${options.presenterToken}`
            )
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
      makeClient: makeClient(),
      makeFacilitatorClient: (email: string = FACILITATOR_EMAIL) =>
        makeClient({ facilitatorEmail: email }),
      fetchRaw,
      fetchApp,
      makeAccessClient: (jwt: string) => makeClient({ accessJwt: jwt }),
      makeDeckClient: (presenterToken: string) =>
        makeClient({ presenterToken }),
      makeBrowserHttpClient: makeHttpClient()
    }
  }
)

export const makeApp = makeAppWith()

export type ApiClient = HttpApiClient.ForApi<typeof Api>

export const makeParticipant = Effect.fnUntraced(
  function*(makeClient: Effect.Effect<ApiClient>) {
    const client = yield* makeClient
    yield* client.participant.join({ payload: { joinCode: TEST_JOIN_CODE } })

    return client
  }
)

export const responseOf = (snapshot: ParticipantSnapshot) => {
  const response = snapshot.response
  if (response === null) {
    return null
  }

  return response.text === null
    ? { pollId: response.pollId, optionId: response.optionId }
    : { pollId: response.pollId, text: response.text }
}

export const reasonOf = (
  error: object
): unknown => ("reason" in error ? error.reason : undefined)

export const entriesOf = (results: ResultsSnapshot) =>
  results.entries.map((entry) => ({ text: entry.text, count: entry.count }))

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

export const pollStatuses = (facilitator: ApiClient["facilitator"]) =>
  Effect.map(
    facilitator.listPresentations(),
    (presentations) =>
      presentations.flatMap((presentation) =>
        presentation.polls.map((poll) => poll.status)
      )
  )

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
 * Live messages travel through web streams, which settle on the real event
 * loop, not on the test clock.
 */
export const delivered = Effect.promise(() =>
  new Promise<void>((resolve) => setTimeout(resolve, 20))
)

export const settle = Effect.gen(function*() {
  yield* Effect.yieldNow
  yield* TestClock.adjust(BATCH_WINDOW)
  yield* delivered
})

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
