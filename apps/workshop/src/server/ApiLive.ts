/**
 * The server side of the HTTP API. It only needs a `SqlClient`, so the same
 * Layer runs on D1 in the Worker and on SQLite in the tests.
 *
 * D1 has no transactions: never use `sql.withTransaction` here.
 */
import { Effect, Layer, Schema } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { SqlClient, SqlSchema } from "effect/sql"
import { Api, Workshop } from "../api/Api.ts"

const WorkshopApiLive = HttpApiBuilder.group(
  Api,
  "workshop",
  Effect.fn(function* (handlers) {
    const sql = yield* SqlClient.SqlClient

    const findWorkshop = SqlSchema.findOne({
      Request: Schema.Void,
      Result: Workshop,
      execute: () => sql`SELECT name FROM workshop LIMIT 1`
    })

    return handlers.handle("get", () => findWorkshop(undefined).pipe(Effect.orDie))
  })
)

export const ApiLive = HttpApiBuilder.layer(Api).pipe(Layer.provide(WorkshopApiLive))
