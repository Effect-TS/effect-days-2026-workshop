import { assert, it } from "@effect/vitest"
import { Effect } from "effect"
import * as TestApp from "./TestApp.ts"

it.effect("shows the Workshop stored in the database", () =>
  Effect.gen(function* () {
    const client = yield* TestApp.makeClient

    const workshop = yield* client.workshop.get()

    assert.strictEqual(workshop.name, "Effect Days 2026 Workshop")
  })
)
