import { PresentationId } from "@workshop/domain"
import { Context, Effect, Layer, type Option, Schema } from "effect"
import { SqlClient, SqlSchema } from "effect/sql"
import { write } from "./statements.ts"

/** A Presentation without its Polls, as `presentations` stores it. */
export const PresentationRecord = Schema.Struct({
  id: PresentationId,
  title: Schema.String
})
export type PresentationRecord = typeof PresentationRecord.Type

export class Presentations extends Context.Service<
  Presentations,
  {
    readonly list: Effect.Effect<ReadonlyArray<PresentationRecord>>
    readonly find: (
      presentationId: PresentationId
    ) => Effect.Effect<Option.Option<PresentationRecord>>
    readonly insert: (title: string) => Effect.Effect<PresentationRecord>
    readonly rename: (
      presentationId: PresentationId,
      title: string
    ) => Effect.Effect<void>
    /** Removes the row only: its Polls and their Responses go first. */
    readonly remove: (presentationId: PresentationId) => Effect.Effect<void>
  }
>()("workshop/Presentations") {}

export const make = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient

  const list = SqlSchema.findAll({
    Request: Schema.Void,
    Result: PresentationRecord,
    execute: () => sql`SELECT id, title FROM presentations ORDER BY id`
  })(undefined).pipe(Effect.orDie)

  const find = SqlSchema.findOneOption({
    Request: PresentationId,
    Result: PresentationRecord,
    execute: (id) => sql`SELECT id, title FROM presentations WHERE id = ${id}`
  })

  return Presentations.of({
    list,
    find: Effect.fnUntraced(function*(presentationId) {
      return yield* find(presentationId)
    }, Effect.orDie),
    insert: Effect.fnUntraced(function*(title) {
      const [row] = yield* sql<{ readonly id: PresentationId }>`
        INSERT INTO presentations (title) VALUES (${title}) RETURNING id
      `
      return PresentationRecord.make({ id: row!.id, title })
    }, Effect.orDie),
    rename: write((presentationId: PresentationId, title: string) =>
      sql`UPDATE presentations SET title = ${title} WHERE id = ${presentationId}`
    ),
    remove: write((presentationId: PresentationId) =>
      sql`DELETE FROM presentations WHERE id = ${presentationId}`
    )
  })
})

export const PresentationsLayer = Layer.effect(Presentations, make)
