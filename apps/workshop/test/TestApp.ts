/**
 * The test harness: the real API Layer, running in-process against a fresh
 * in-memory SQLite database, called through the typed HttpApi client.
 *
 * Requests go through `HttpRouter.toWebHandler`, so routing, encoding and
 * decoding are the same as on the Worker. No port is opened.
 */
import { SqliteClient } from "@effect/sql-sqlite-node"
import { Effect, Layer } from "effect"
import { FetchHttpClient, HttpClient, HttpRouter, HttpServer } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { SqlClient } from "effect/sql"
import * as Fs from "node:fs"
import { Api } from "../src/api/Api.ts"
import { ApiLive } from "../src/server/ApiLive.ts"

const migrationsDir = new URL("../migrations/", import.meta.url)

/**
 * Applies `migrations/*.sql` in name order, as Alchemy does for D1.
 * Each file holds exactly one statement, because SQLite runs only the first
 * statement of a multi-statement string.
 */
const Migrations = Layer.effectDiscard(
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    const files = Fs.readdirSync(migrationsDir)
      .filter((file) => file.endsWith(".sql"))
      .toSorted()
    for (const file of files) {
      yield* sql.unsafe(Fs.readFileSync(new URL(file, migrationsDir), "utf8"))
    }
  })
)

const Database = Migrations.pipe(Layer.provideMerge(SqliteClient.layer({ filename: ":memory:" })))

/** Starts a fresh app with an empty database and returns a client for it. */
export const makeClient = Effect.gen(function* () {
  const app = HttpRouter.toWebHandler(ApiLive.pipe(Layer.provide(Database), Layer.provide(HttpServer.layerServices)), {
    disableLogger: true
  })
  yield* Effect.addFinalizer(() => Effect.promise(app.dispose))

  const fetchFromApp: typeof fetch = (input, init) => app.handler(new Request(input, init))
  const httpClient = (yield* HttpClient.HttpClient.pipe(Effect.provide(FetchHttpClient.layer))).pipe(
    HttpClient.transformResponse(Effect.provideService(FetchHttpClient.Fetch, fetchFromApp))
  )
  return yield* HttpApiClient.makeWith(Api, { httpClient, baseUrl: "http://localhost" })
})
