import { assert, describe, it } from "@effect/vitest"
import { PollId, PollOptionId, type ResultsSnapshot } from "@workshop/domain"
import { Option } from "effect"
import {
  expectedResponse,
  ResultsOverlay,
  withResponseChanged
} from "../src/web/results/services/ResultsOverlay.ts"

const pollId = PollId.make(1)
const a = PollOptionId.make(10)
const b = PollOptionId.make(11)

const choice = (
  revision: number,
  { countA, countB }: { readonly countA: number; readonly countB: number }
): ResultsSnapshot => ({
  pollId,
  status: "active",
  kind: "multipleChoice",
  question: "Pick one",
  hidden: false,
  options: [
    { id: a, label: "A", count: countA },
    { id: b, label: "B", count: countB }
  ],
  entries: [],
  total: countA + countB,
  revision
})

const counts = (maybeResults: Option.Option<ResultsSnapshot>) =>
  Option.match(maybeResults, {
    onNone: () => null,
    onSome: (
      results
    ) => [results.options.map((option) => option.count), results.total]
  })

const answerA = expectedResponse(pollId, { optionId: a })
const answerB = expectedResponse(pollId, { optionId: b })

describe("Optimistic poll results", () => {
  it("counts a first answer at once, and drops the overlay once the server counts it", () => {
    const overlay = new ResultsOverlay()
    overlay.received(choice(5, { countA: 2, countB: 1 }))
    const write = overlay.issue(pollId, {
      maybeFrom: Option.none(),
      to: answerA
    })
    assert.deepStrictEqual(counts(overlay.view(pollId)), [[3, 1], 4])

    overlay.confirm(write, 7)
    // A snapshot from before the write still needs the overlay.
    overlay.received(choice(6, { countA: 2, countB: 2 }))
    assert.deepStrictEqual(counts(overlay.view(pollId)), [[3, 2], 5])

    overlay.received(choice(7, { countA: 3, countB: 2 }))
    assert.deepStrictEqual(counts(overlay.view(pollId)), [[3, 2], 5])
  })

  it("moves a changed answer between options without changing the total", () => {
    const overlay = new ResultsOverlay()
    overlay.received(choice(5, { countA: 2, countB: 1 }))
    overlay.issue(pollId, { maybeFrom: Option.some(answerA), to: answerB })
    assert.deepStrictEqual(counts(overlay.view(pollId)), [[1, 2], 3])
  })

  it("holds back snapshots that arrive while a write is in flight", () => {
    const overlay = new ResultsOverlay()
    overlay.received(choice(5, { countA: 2, countB: 1 }))
    const write = overlay.issue(pollId, {
      maybeFrom: Option.none(),
      to: answerA
    })
    // This one already counts the write: showing it with the overlay would count it twice.
    overlay.received(choice(6, { countA: 3, countB: 1 }))
    assert.deepStrictEqual(counts(overlay.view(pollId)), [[3, 1], 4])

    overlay.confirm(write, 6)
    assert.deepStrictEqual(counts(overlay.view(pollId)), [[3, 1], 4])
  })

  it("goes back to the server's results when a write fails", () => {
    const overlay = new ResultsOverlay()
    overlay.received(choice(5, { countA: 2, countB: 1 }))
    const write = overlay.issue(pollId, {
      maybeFrom: Option.some(answerB),
      to: answerA
    })
    overlay.received(choice(6, { countA: 2, countB: 2 }))
    overlay.drop(write)
    assert.deepStrictEqual(counts(overlay.view(pollId)), [[2, 2], 4])
  })

  it("follows queued changes of mind, each against the snapshots that predate it", () => {
    const overlay = new ResultsOverlay()
    overlay.received(choice(5, { countA: 0, countB: 0 }))
    const first = overlay.issue(pollId, {
      maybeFrom: Option.none(),
      to: answerA
    })
    overlay.confirm(first, 6)
    const second = overlay.issue(pollId, {
      maybeFrom: Option.none(),
      to: answerB
    })
    assert.deepStrictEqual(counts(overlay.view(pollId)), [[0, 1], 1])

    overlay.confirm(second, 7)
    overlay.received(choice(6, { countA: 1, countB: 0 }))
    assert.deepStrictEqual(counts(overlay.view(pollId)), [[0, 1], 1])
    overlay.received(choice(7, { countA: 0, countB: 1 }))
    assert.deepStrictEqual(counts(overlay.view(pollId)), [[0, 1], 1])
  })

  it("only moves the total while counts are hidden", () => {
    const hidden: ResultsSnapshot = {
      ...choice(5, { countA: 0, countB: 0 }),
      hidden: true,
      options: [
        { id: a, label: "A" },
        { id: b, label: "B" }
      ],
      total: 3
    }
    const changed = withResponseChanged(hidden, {
      maybeFrom: Option.none(),
      to: answerA
    })
    assert.deepStrictEqual(changed.options, hidden.options)
    assert.strictEqual(changed.total, 4)
  })

  it("moves a Word Cloud entry and keeps the server's order", () => {
    const cloud: ResultsSnapshot = {
      ...choice(5, { countA: 0, countB: 0 }),
      kind: "wordCloud",
      options: [],
      entries: [
        { text: "effect", count: 2 },
        { text: "streams", count: 1 }
      ],
      total: 3
    }
    const changed = withResponseChanged(cloud, {
      maybeFrom: Option.some(expectedResponse(pollId, { text: "effect" })),
      to: expectedResponse(pollId, { text: "  Fibers " })
    })
    assert.deepStrictEqual(changed.entries, [
      { text: "effect", count: 1 },
      { text: "fibers", count: 1 },
      { text: "streams", count: 1 }
    ])
    assert.strictEqual(changed.total, 3)
  })
})
