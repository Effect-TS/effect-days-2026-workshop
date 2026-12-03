import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import * as TestApp from "./TestApp.ts"

describe("Presentations", () => {
  it.effect("a Facilitator creates a Presentation and sees it listed", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const facilitator = yield* makeFacilitatorClient()

      const created = yield* facilitator.facilitator.createPresentation({
        payload: { title: "Opening keynote" }
      })
      const listed = yield* facilitator.facilitator.listPresentations()

      assert.strictEqual(created.title, "Opening keynote")
      assert.deepStrictEqual(created.polls, [])
      assert.deepStrictEqual(
        listed.map((p) => ({ id: p.id, title: p.title })),
        [{ id: created.id, title: "Opening keynote" }]
      )
    }))

  it.effect("a Presentation needs a title", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()

      const error = yield* facilitator.createPresentation({
        payload: { title: "   " }
      }).pipe(Effect.flip)
      const listed = yield* facilitator.listPresentations()

      assert.strictEqual(error._tag, "InvalidPresentation")
      assert.deepStrictEqual(listed, [])
    }))
})
