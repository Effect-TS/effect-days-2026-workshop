import { assert, describe, it } from "@effect/vitest"
import { PollId, stepPoll } from "@workshop/domain"

const [first, second, third] = [PollId.make(11), PollId.make(12), PollId.make(13)]
const pollIds = [first, second, third]

describe("Presenter View arrows", () => {
  it("the right arrow from the join screen goes to the first Poll", () => {
    assert.strictEqual(stepPoll(pollIds, null, "next"), first)
  })

  it("the arrows move to the next and previous Poll", () => {
    assert.strictEqual(stepPoll(pollIds, first, "next"), second)
    assert.strictEqual(stepPoll(pollIds, third, "previous"), second)
  })

  it("the arrows stop at either end", () => {
    assert.isUndefined(stepPoll(pollIds, third, "next"))
    assert.isUndefined(stepPoll(pollIds, first, "previous"))
    assert.isUndefined(stepPoll(pollIds, null, "previous"))
  })

  it("a Poll no longer in the Presentation counts as the join screen", () => {
    assert.strictEqual(stepPoll(pollIds, PollId.make(99), "next"), first)
  })

  it("a Presentation without Polls has nowhere to go", () => {
    assert.isUndefined(stepPoll([], null, "next"))
  })
})
