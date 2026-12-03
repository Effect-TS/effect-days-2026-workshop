import { assert, describe, it } from "@effect/vitest"
import { PollId, stepPoll } from "@workshop/domain"
import { Option } from "effect"

const [first, second, third] = [
  PollId.make(11),
  PollId.make(12),
  PollId.make(13)
]
const pollIds = [first, second, third]

describe("Presenter View arrows", () => {
  it("the right arrow from the join screen goes to the first Poll", () => {
    assert.deepStrictEqual(
      stepPoll(pollIds, Option.none(), "next"),
      Option.some(first)
    )
  })

  it("the arrows move to the next and previous Poll", () => {
    assert.deepStrictEqual(
      stepPoll(pollIds, Option.some(first), "next"),
      Option.some(second)
    )
    assert.deepStrictEqual(
      stepPoll(pollIds, Option.some(third), "previous"),
      Option.some(second)
    )
  })

  it("the arrows stop at either end", () => {
    assert.isTrue(Option.isNone(stepPoll(pollIds, Option.some(third), "next")))
    assert.isTrue(
      Option.isNone(stepPoll(pollIds, Option.some(first), "previous"))
    )
    assert.isTrue(Option.isNone(stepPoll(pollIds, Option.none(), "previous")))
  })

  it("a Poll no longer in the Presentation counts as the join screen", () => {
    assert.deepStrictEqual(
      stepPoll(pollIds, Option.some(PollId.make(99)), "next"),
      Option.some(first)
    )
  })

  it("a Presentation without Polls has nowhere to go", () => {
    assert.isTrue(Option.isNone(stepPoll([], Option.none(), "next")))
  })
})
