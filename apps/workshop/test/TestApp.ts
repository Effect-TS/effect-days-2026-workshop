/**
 * The test harness: the real `ApiLayer`, with the Workshop room service on a
 * fresh in-memory SQLite database, called through typed HttpApi clients.
 *
 * Requests go through `HttpRouter.toWebHandler`, so routing, cookies,
 * encoding and decoding are the same as in the Durable Object. No port is
 * opened. Each client has its own cookie jar, so each one is a separate device.
 */
import { SqliteClient } from "@effect/sql-sqlite-node"
import { Api, CLOUDFLARE_ACCESS_JWT_HEADER, STAND_IN_FACILITATOR_HEADER } from "@workshop/domain"
import { Effect, Layer } from "effect"
import { FetchHttpClient, HttpClient, HttpRouter, HttpServer } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { ApiLayer } from "../src/server/ApiLayer.ts"
import * as FacilitatorIdentity from "../src/server/FacilitatorIdentity.ts"
import * as WorkshopRoom from "../src/server/WorkshopRoom.ts"

export const FACILITATOR_EMAIL = "facilitator@example.com"

export interface AppOptions {
  /** How the app identifies Facilitators. Defaults to the stand-in identity. */
  readonly identity?: Layer.Layer<FacilitatorIdentity.FacilitatorIdentity> | undefined
}

export interface ClientOptions {
  /** Signs every request in as this Facilitator through the stand-in identity header. */
  readonly facilitatorEmail?: string | undefined
  /** Sends this Cloudflare Access JWT on every request, as the Access edge does. */
  readonly accessJwt?: string | undefined
}

/**
 * Starts a fresh app with an empty Workshop and returns factories for
 * independent clients.
 */
export const makeAppWith = Effect.fnUntraced(function* (appOptions?: AppOptions) {
  const app = HttpRouter.toWebHandler(
    ApiLayer.pipe(
      Layer.provide(WorkshopRoom.layer),
      Layer.provide(SqliteClient.layer({ filename: ":memory:" })),
      Layer.provide(appOptions?.identity ?? FacilitatorIdentity.layerStandIn),
      Layer.provide(HttpServer.layerServices)
    ),
    { disableLogger: true }
  )
  yield* Effect.addFinalizer(() => Effect.promise(app.dispose))

  const makeClient = (options?: ClientOptions) =>
    Effect.gen(function* () {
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
        const response = await app.handler(request)
        applySetCookies(cookies, response.headers)
        return response
      }

      const httpClient = (yield* HttpClient.HttpClient.pipe(Effect.provide(FetchHttpClient.layer))).pipe(
        HttpClient.transformResponse(Effect.provideService(FetchHttpClient.Fetch, fetchFromApp))
      )
      return yield* HttpApiClient.makeWith(Api, { httpClient, baseUrl: "http://localhost" })
    })

  return {
    /** A client with no identity: a stranger, or a Participant once joining exists. */
    makeClient: makeClient(),
    /** A client signed in as a Facilitator. */
    makeFacilitatorClient: (email: string = FACILITATOR_EMAIL) => makeClient({ facilitatorEmail: email }),
    /** A client whose requests carry `jwt`, as if they came through Cloudflare Access. */
    makeAccessClient: (jwt: string) => makeClient({ accessJwt: jwt })
  }
})

/** {@link makeAppWith} with the stand-in Facilitator identity. */
export const makeApp = makeAppWith()

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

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
