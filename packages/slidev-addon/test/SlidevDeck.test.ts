import { assert, describe, it } from "@effect/vitest"
import * as TestApp from "@workshop/app/TestApp"
import { Effect } from "effect"
import { decodePresentations, pollAtPosition } from "../components/deckPolls.ts"
import {
  cloudWords,
  decodeResultsMessage,
  isNewer,
  resultRows,
  statusLabel,
  streamGone
} from "../components/deckResults.ts"

describe("Slidev deck", () => {
  it.effect("a deck lists the Presentations with its Presenter Token and finds each Poll by position", () =>
    Effect.gen(function*() {
      const { fetchRaw, makeClient, makeFacilitatorClient } = yield* TestApp
        .makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const presentation = yield* facilitator.createPresentation({
        payload: { title: "Afternoon" }
      })
      const add = (question: string) =>
        facilitator.addMultipleChoicePoll({
          params: { presentationId: presentation.id },
          payload: { question, options: ["Yes", "No"] }
        })
      const first = yield* add("Ready?")
      const second = yield* add("Coffee?")
      const created = yield* facilitator.createPresenterToken()
      const { deck: anonymous } = yield* makeClient
      // As the deck's `workshopDeck.ts` does it.
      const listFromDeck = Effect.flatMap(
        fetchRaw("/api/deck/presentations", {
          headers: {
            origin: "https://slides.example.com",
            authorization: `Bearer ${created.secret}`
          }
        }),
        (response) => Effect.promise(() => response.json())
      ).pipe(Effect.map(decodePresentations))

      const listed = (yield* listFromDeck) ?? []
      const before = [1, 2, 3].map((n) =>
        pollAtPosition(listed, presentation.id, n)
      )
      yield* facilitator.reorderPolls({
        params: { presentationId: presentation.id },
        payload: { pollIds: [second.id, first.id] }
      })
      const reordered = pollAtPosition(
        (yield* listFromDeck) ?? [],
        presentation.id,
        1
      )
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
      assert.deepStrictEqual(pollAtPosition(listed, presentation.id + 1, 1), {
        _tag: "NoPresentation"
      })
      assert.strictEqual(missing._tag, "Unauthorized")
    }))

  it.effect("Deck control answers a deck on another origin; other endpoints don't", () =>
    Effect.gen(function*() {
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

      const listing = yield* preflight("/api/deck/presentations", "GET")
      const activating = yield* preflight("/api/deck/polls/1/activate", "POST")
      const unauthorized = yield* fetchRaw("/api/deck/presentations", {
        headers: { origin: "https://slides.example.com" }
      })
      const facilitator = yield* fetchRaw("/api/facilitator/presentations", {
        headers: { origin: "https://slides.example.com" }
      })

      assert.strictEqual(listing.status, 204)
      assert.strictEqual(
        listing.headers.get("access-control-allow-origin"),
        "*"
      )
      assert.include(
        listing.headers.get("access-control-allow-headers") ?? "",
        "authorization"
      )
      assert.include(
        activating.headers.get("access-control-allow-methods") ?? "",
        "POST"
      )
      assert.strictEqual(unauthorized.status, 401)
      assert.strictEqual(
        unauthorized.headers.get("access-control-allow-origin"),
        "*"
      )
      assert.isNull(facilitator.headers.get("access-control-allow-origin"))
    }))

  it.effect("a deck on another origin follows a Poll's live results and decodes them", () =>
    Effect.gen(function*() {
      const { fetchRaw, makeClient, makeFacilitatorClient } = yield* TestApp
        .makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces",
        "Both"
      ])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      for (
        const option of [poll.options[1]!, poll.options[1]!, poll.options[0]!]
      ) {
        const participant = yield* TestApp.makeParticipant(makeClient)
        yield* participant.participant.respond({
          params: { pollId: poll.id },
          payload: { optionId: option.id }
        })
      }
      yield* TestApp.settle

      // As `<LivePoll>`'s EventSource does it: a plain GET, no credentials.
      const response = yield* fetchRaw(`/api/live/polls/${poll.id}`, {
        headers: {
          origin: "https://slides.example.com",
          accept: "text/event-stream"
        }
      })
      const data = yield* Effect.promise(() => firstEventData(response))
      const participantStream = yield* fetchRaw("/api/live/participant", {
        headers: { origin: "https://slides.example.com" }
      })

      assert.strictEqual(response.status, 200)
      assert.strictEqual(
        response.headers.get("access-control-allow-origin"),
        "*"
      )
      assert.include(
        response.headers.get("content-type") ?? "",
        "text/event-stream"
      )
      assert.isNull(
        participantStream.headers.get("access-control-allow-origin")
      )

      const results = decodeResultsMessage(data)
      assert.isNotNull(results)
      assert.deepStrictEqual(
        { ...results, revision: 0 },
        {
          pollId: poll.id,
          status: "active",
          kind: "multipleChoice",
          question: "Tabs or spaces?",
          hidden: false,
          options: [
            { label: "Tabs", count: 1 },
            { label: "Spaces", count: 2 },
            { label: "Both", count: 0 }
          ],
          entries: [],
          total: 3,
          revision: 0
        }
      )
      assert.deepStrictEqual(resultRows(results), [
        { key: "A", label: "Tabs", count: 1, share: 33, leading: false },
        { key: "B", label: "Spaces", count: 2, share: 67, leading: true },
        { key: "C", label: "Both", count: 0, share: 0, leading: false }
      ])
      assert.strictEqual(statusLabel(results.status), "Live")
      assert.strictEqual(statusLabel("closed"), "Closed")
      assert.isTrue(
        isNewer({ ...results, revision: results.revision + 1 }, results)
      )
      assert.isFalse(
        isNewer({ ...results, revision: results.revision - 1 }, results)
      )
      assert.isNull(decodeResultsMessage("not json"))
      assert.isNull(
        decodeResultsMessage(
          JSON.stringify({ _tag: "ParticipantSnapshot", snapshot: {} })
        )
      )
    }))

  it("a Word Cloud puts its most given entries in the middle, sized by count", () => {
    const words = cloudWords({
      pollId: 1,
      status: "active",
      kind: "wordCloud",
      question: "One word?",
      hidden: false,
      options: [],
      entries: [
        { text: "effect", count: 3 },
        { text: "types", count: 2 },
        { text: "fibers", count: 1 }
      ],
      total: 6,
      revision: 1
    })

    assert.deepStrictEqual(words, [
      { text: "types", count: 2, size: 2.25 },
      { text: "effect", count: 3, size: 3.5 },
      { text: "fibers", count: 1, size: 1 }
    ])
  })

  it.effect("a closed results stream is gone once its Poll is deleted, so the deck stops reconnecting", () =>
    Effect.gen(function*() {
      const { fetchApp, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      const url = `http://localhost/api/live/polls/${poll.id}`

      const whileOpen = yield* Effect.promise(() => streamGone(url, fetchApp))
      yield* facilitator.deletePoll({ params: { pollId: poll.id } })
      const afterDelete = yield* Effect.promise(() => streamGone(url, fetchApp))

      assert.deepStrictEqual({ whileOpen, afterDelete }, {
        whileOpen: false,
        afterDelete: true
      })
    }))
})

async function firstEventData(response: Response): Promise<string> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let text = ""
  try {
    while (!text.includes("\n\n")) {
      const { done, value } = await reader.read()
      if (done) break
      text += value
    }
  } finally {
    await reader.cancel()
  }
  const event = text.split("\n\n")[0] ?? ""
  return event
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n")
}
