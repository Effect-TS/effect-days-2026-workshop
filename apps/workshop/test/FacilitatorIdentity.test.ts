import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import * as TestApp from "./TestApp.ts"

describe("Facilitator identity", () => {
  it.effect("Facilitator endpoints reject a client with no Facilitator identity", () =>
    Effect.gen(function* () {
      const { makeClient } = yield* TestApp.makeApp
      const stranger = yield* makeClient

      const listError = yield* stranger.facilitator.listPresentations().pipe(Effect.flip)
      const createError = yield* stranger.facilitator
        .createPresentation({ payload: { title: "Sneaky" } })
        .pipe(Effect.flip)

      assert.strictEqual(listError._tag, "Unauthorized")
      assert.strictEqual(createError._tag, "Unauthorized")
    })
  )

  it.effect("a blank stand-in email is not a Facilitator", () =>
    Effect.gen(function* () {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const blank = yield* makeFacilitatorClient("   ")

      const error = yield* blank.facilitator.listPresentations().pipe(Effect.flip)

      assert.strictEqual(error._tag, "Unauthorized")
    })
  )
})
