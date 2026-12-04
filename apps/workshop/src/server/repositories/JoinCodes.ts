import { JoinCodeVersion } from "@workshop/domain"
import { Context, Effect, Layer, Schema } from "effect"
import { SqlClient, SqlSchema } from "effect/sql"
import { write } from "./statements.ts"

export const CurrentJoinCode = Schema.Struct({
  code: Schema.String,
  version: JoinCodeVersion
})
export type CurrentJoinCode = typeof CurrentJoinCode.Type

/** `join_code`: the one current Join Code and how many times it changed. */
export class JoinCodes extends Context.Service<
  JoinCodes,
  {
    /** Stores the starting Join Code unless one is already stored. */
    readonly seed: (code: string) => Effect.Effect<void>
    readonly current: Effect.Effect<CurrentJoinCode>
    /** Bumps the version even when the code is the same. */
    readonly replace: (code: string) => Effect.Effect<JoinCodeVersion>
  }
>()("workshop/JoinCodes") {}

export const make = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient

  const current = SqlSchema.findOne({
    Request: Schema.Void,
    Result: CurrentJoinCode,
    execute: () => sql`SELECT code, version FROM join_code WHERE id = 1`
  })(undefined).pipe(Effect.orDie)

  return JoinCodes.of({
    seed: write((code: string) =>
      sql`
        INSERT INTO join_code (id, code, version) VALUES (1, ${code}, 1) ON CONFLICT DO NOTHING
      `
    ),
    current,
    replace: Effect.fnUntraced(function*(code) {
      const [row] = yield* sql<{ readonly version: JoinCodeVersion }>`
        UPDATE join_code SET code = ${code}, version = version + 1 WHERE id = 1 RETURNING version
      `
      return row!.version
    }, Effect.orDie)
  })
})

export const JoinCodesLayer = Layer.effect(JoinCodes, make)
