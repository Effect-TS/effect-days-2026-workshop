/**
 * The test harness: the real API Layer, running in-process against a fresh
 * in-memory SQLite database, called through typed HttpApi clients with
 * per-client cookie jars.
 *
 * Requests go through `HttpRouter.toWebHandler`, so routing, cookies,
 * encoding, and decoding are the same as on the Worker. No port is opened.
 */
import { SqliteClient } from "@effect/sql-sqlite-node"
import { Api } from "@workshop/domain"
import { ConfigProvider, Effect, Layer } from "effect"
import { FetchHttpClient, HttpClient, HttpRouter, HttpServer } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { SqlClient } from "effect/sql"
import * as Fs from "node:fs"
import { ApiLayer } from "../src/server/ApiLayer.ts"

const migrationsDir = new URL("../migrations/", import.meta.url)

export const TEST_JOIN_CODE = "test-join-code"
export const TEST_FACILITATOR_SECRET = "test-facilitator-secret"

/**
 * Starts a fresh app with an empty database and returns a factory for
 * independent cookie-aware clients (simulating separate browsers/devices).
 */
export const makeApp = (options?: { readonly joinCode?: string; readonly facilitatorSecret?: string }) =>
  Effect.gen(function* () {
    const configProvider = ConfigProvider.fromEnvRecord({
      JOIN_CODE: options?.joinCode ?? TEST_JOIN_CODE,
      FACILITATOR_SECRET: options?.facilitatorSecret ?? TEST_FACILITATOR_SECRET
    })

    const app = HttpRouter.toWebHandler(
      ApiLayer.pipe(
        Layer.provide(DatabaseLayer),
        Layer.provide(HttpServer.layerServices),
        Layer.provide(ConfigProvider.layer(configProvider))
      ),
      { disableLogger: true }
    )
    yield* Effect.addFinalizer(() => Effect.promise(app.dispose))

    const makeClient = Effect.gen(function* () {
      const cookies = new Map<string, string>()

      const fetchFromApp: typeof fetch = async (input, init) => {
        const request = new Request(input, init)
        const cookieHeader = formatCookieHeader(cookies)
        if (cookieHeader !== undefined) {
          request.headers.set("cookie", cookieHeader)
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

    return { makeClient }
  })

/** Starts a fresh app with an empty database and returns a single client for it. */
export const makeClient = Effect.gen(function* () {
  const { makeClient: create } = yield* makeApp()
  return yield* create
})

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/**
 * Applies `migrations/*.sql` in name order, as Alchemy does for D1.
 * Splits multi-statement migration files on `;` so SQLite runs every statement.
 */
const MigrationsLayer = Layer.effectDiscard(
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    const files = Fs.readdirSync(migrationsDir)
      .filter((file) => file.endsWith(".sql"))
      .toSorted()
    for (const file of files) {
      const content = Fs.readFileSync(new URL(file, migrationsDir), "utf8")
      const statements = content
        .split(";")
        .map((statement) => statement.trim())
        .filter((statement) => statement.length > 0)
      for (const statement of statements) {
        yield* sql.unsafe(statement)
      }
    }
  })
)

const DatabaseLayer = MigrationsLayer.pipe(Layer.provideMerge(SqliteClient.layer({ filename: ":memory:" })))

function applySetCookies(jar: Map<string, string>, headers: Headers): void {
  const setCookies = headers.getSetCookie()
  for (const header of setCookies) {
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
