import { SqliteClient } from "@effect/sql-sqlite-node"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { Migrator } from "effect/sql"
import { migrations } from "../src/server/migrations/index.ts"
import {
  RoomChanges,
  RoomChangesLayer,
  WorkshopChange
} from "../src/server/RoomChanges.ts"

const TestLayer = RoomChangesLayer.pipe(
  Layer.provideMerge(
    Layer.effectDiscard(
      Migrator.make({})({ loader: Migrator.fromRecord(migrations) })
    )
  ),
  Layer.provide(SqliteClient.layer({ filename: ":memory:" })),
  Layer.orDie
)

describe("Room changes", () => {
  it.effect("listeners hear a change only once its transaction commits, and never after a rollback", () =>
    Effect.gen(function*() {
      const changes = yield* RoomChanges
      const heard: Array<string> = []
      yield* changes.onChange((change) =>
        Effect.sync(() => heard.push(change._tag))
      )

      yield* changes
        .transaction(
          Effect.andThen(
            changes.record(WorkshopChange.JoinCodeChanged()),
            Effect.fail("refused")
          )
        )
        .pipe(Effect.flip)
      const afterRollback = yield* changes.currentRevision

      const heardBeforeCommit = yield* changes.transaction(
        Effect.gen(function*() {
          yield* changes.record(WorkshopChange.JoinCodeChanged())
          yield* changes.record(WorkshopChange.JoinCodeChanged())
          return [...heard]
        })
      )

      assert.deepStrictEqual(
        {
          afterRollback,
          heardBeforeCommit,
          heard,
          revision: yield* changes.currentRevision
        },
        {
          afterRollback: 0,
          heardBeforeCommit: [],
          heard: ["JoinCodeChanged", "JoinCodeChanged"],
          // One bump per transaction, however many changes it records.
          revision: 1
        }
      )
    }).pipe(Effect.scoped, Effect.provide(TestLayer)))
})
