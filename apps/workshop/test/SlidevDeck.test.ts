import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { decodePresentations, pollAtPosition } from "../slidev/deckPolls.ts"
import * as TestApp from "./TestApp.ts"

describe("Slidev deck", () => {
  it.effect("a deck lists the Presentations with its Embed Key and finds each Poll by position", () =>
    Effect.gen(function* () {
      const { fetchRaw, makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const presentation = yield* facilitator.createPresentation({ payload: { title: "Afternoon" } })
      const add = (question: string) =>
        facilitator.addMultipleChoicePoll({
          params: { presentationId: presentation.id },
          payload: { question, options: ["Yes", "No"] }
        })
      const first = yield* add("Ready?")
      const second = yield* add("Coffee?")
      const created = yield* facilitator.createEmbedKey()
      const { embed: anonymous } = yield* makeClient
      // As the deck's `workshopDeck.ts` does it.
      const listFromDeck = Effect.flatMap(
        fetchRaw("/api/embed/presentations", {
          headers: { origin: "https://slides.example.com", authorization: `Bearer ${created.secret}` }
        }),
        (response) => Effect.promise(() => response.json())
      ).pipe(Effect.map(decodePresentations))

      const listed = (yield* listFromDeck) ?? []
      const before = [1, 2, 3].map((n) => pollAtPosition(listed, presentation.id, n))
      yield* facilitator.reorderPolls({
        params: { presentationId: presentation.id },
        payload: { pollIds: [second.id, first.id] }
      })
      const reordered = pollAtPosition((yield* listFromDeck) ?? [], presentation.id, 1)
      const missing = yield* anonymous.listPresentations().pipe(Effect.flip)

      assert.deepStrictEqual(listed, [
        {
          id: presentation.id,
          title: "Afternoon",
          polls: [
            { id: first.id, question: "Ready?" },
            { id: second.id, question: "Coffee?" }
          ]
        }
      ])
      assert.isNull(decodePresentations({ error: "nope" }))
      assert.deepStrictEqual(before, [
        { _tag: "Found", pollId: first.id },
        { _tag: "Found", pollId: second.id },
        { _tag: "NoPoll", pollCount: 2 }
      ])
      assert.deepStrictEqual(reordered, { _tag: "Found", pollId: second.id })
      assert.deepStrictEqual(pollAtPosition(listed, presentation.id + 1, 1), { _tag: "NoPresentation" })
      assert.strictEqual(missing._tag, "Unauthorized")
    })
  )

  it.effect("Embed control answers a deck on another origin; other endpoints don't", () =>
    Effect.gen(function* () {
      const { fetchRaw } = yield* TestApp.makeApp
      const preflight = (path: string, method: string) =>
        fetchRaw(path, {
          method: "OPTIONS",
          headers: {
            origin: "https://slides.example.com",
            "access-control-request-method": method,
            "access-control-request-headers": "authorization"
          }
        })

      const listing = yield* preflight("/api/embed/presentations", "GET")
      const activating = yield* preflight("/api/embed/polls/1/activate", "POST")
      const unauthorized = yield* fetchRaw("/api/embed/presentations", {
        headers: { origin: "https://slides.example.com" }
      })
      const facilitator = yield* fetchRaw("/api/facilitator/presentations", {
        headers: { origin: "https://slides.example.com" }
      })

      assert.strictEqual(listing.status, 204)
      assert.strictEqual(listing.headers.get("access-control-allow-origin"), "*")
      assert.include(listing.headers.get("access-control-allow-headers") ?? "", "authorization")
      assert.include(activating.headers.get("access-control-allow-methods") ?? "", "POST")
      assert.strictEqual(unauthorized.status, 401)
      assert.strictEqual(unauthorized.headers.get("access-control-allow-origin"), "*")
      assert.isNull(facilitator.headers.get("access-control-allow-origin"))
    })
  )
})
