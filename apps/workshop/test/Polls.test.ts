import { assert, describe, it } from "@effect/vitest"
import { PresentationId } from "@workshop/domain"
import { Effect } from "effect"
import * as TestApp from "./TestApp.ts"

describe("Multiple Choice Polls", () => {
  it.effect("a Facilitator adds Polls to a Presentation and sees them listed in order", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const presentation = yield* facilitator.createPresentation({
        payload: { title: "Effect in production" }
      })

      const first = yield* facilitator.addMultipleChoicePoll({
        params: { presentationId: presentation.id },
        payload: {
          question: "  Which runtime do you deploy to?  ",
          options: [" Node ", "Bun", "Workers"]
        }
      })
      yield* facilitator.addMultipleChoicePoll({
        params: { presentationId: presentation.id },
        payload: { question: "Tabs or spaces?", options: ["Tabs", "Spaces"] }
      })
      const [listed] = yield* facilitator.listPresentations()

      assert.strictEqual(first.question, "Which runtime do you deploy to?")
      assert.strictEqual(first.status, "draft")
      assert.deepStrictEqual(
        first.options.map((option) => option.label),
        ["Node", "Bun", "Workers"]
      )
      assert.deepStrictEqual(
        listed?.polls.map((poll) => ({
          question: poll.question,
          kind: poll.kind,
          options: poll.options.map((option) => option.label)
        })),
        [
          {
            question: "Which runtime do you deploy to?",
            kind: "multipleChoice",
            options: ["Node", "Bun", "Workers"]
          },
          {
            question: "Tabs or spaces?",
            kind: "multipleChoice",
            options: ["Tabs", "Spaces"]
          }
        ]
      )
    }))

  it.effect("each option gets its own stable id", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const presentation = yield* facilitator.createPresentation({
        payload: { title: "Talk" }
      })

      const poll = yield* facilitator.addMultipleChoicePoll({
        params: { presentationId: presentation.id },
        payload: { question: "Pick one", options: ["A", "B", "C"] }
      })
      const [listed] = yield* facilitator.listPresentations()

      assert.strictEqual(
        new Set(poll.options.map((option) => option.id)).size,
        3
      )
      assert.deepStrictEqual(listed?.polls[0]?.options, poll.options)
    }))

  it.effect("both Facilitators see every Presentation", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const alice = yield* makeFacilitatorClient("alice@example.com")
      const bob = yield* makeFacilitatorClient("bob@example.com")

      yield* alice.facilitator.createPresentation({
        payload: { title: "Morning talk" }
      })
      yield* bob.facilitator.createPresentation({
        payload: { title: "Afternoon talk" }
      })
      const seenByAlice = yield* alice.facilitator.listPresentations()

      assert.deepStrictEqual(
        seenByAlice.map((presentation) => presentation.title),
        ["Morning talk", "Afternoon talk"]
      )
    }))

  it.effect("a Multiple Choice Poll needs 2 to 10 options", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const presentation = yield* facilitator.createPresentation({
        payload: { title: "Talk" }
      })
      const add = (options: ReadonlyArray<string>) =>
        facilitator.addMultipleChoicePoll({
          params: { presentationId: presentation.id },
          payload: { question: "Pick one", options }
        })

      const tooFew = yield* add(["Only"]).pipe(Effect.flip)
      const tooMany = yield* add(
        Array.from({ length: 11 }, (_, i) => `Option ${i + 1}`)
      ).pipe(Effect.flip)
      const blankOption = yield* add(["Yes", "   "]).pipe(Effect.flip)
      yield* add(["Yes", "No"])
      yield* add(Array.from({ length: 10 }, (_, i) => `Option ${i + 1}`))
      const [listed] = yield* facilitator.listPresentations()

      assert.strictEqual(tooFew._tag, "InvalidPoll")
      assert.deepStrictEqual(TestApp.reasonOf(tooFew), {
        _tag: "OptionCount",
        min: 2,
        max: 10
      })
      assert.strictEqual(tooMany._tag, "InvalidPoll")
      assert.deepStrictEqual(TestApp.reasonOf(tooMany), {
        _tag: "OptionCount",
        min: 2,
        max: 10
      })
      assert.strictEqual(blankOption._tag, "InvalidPoll")
      assert.deepStrictEqual(TestApp.reasonOf(blankOption), {
        _tag: "OptionLabelLength",
        max: 60
      })
      assert.deepStrictEqual(
        listed?.polls.map((poll) => poll.options.length),
        [2, 10]
      )
    }))

  it.effect("a Poll needs a question", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const presentation = yield* facilitator.createPresentation({
        payload: { title: "Talk" }
      })

      const error = yield* facilitator
        .addMultipleChoicePoll({
          params: { presentationId: presentation.id },
          payload: { question: "  ", options: ["Yes", "No"] }
        })
        .pipe(Effect.flip)

      assert.strictEqual(error._tag, "InvalidPoll")
      assert.deepStrictEqual(TestApp.reasonOf(error), {
        _tag: "QuestionLength",
        max: 200
      })
    }))

  it.effect("adding a Poll to a missing Presentation fails with PresentationNotFound", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()

      const error = yield* facilitator
        .addMultipleChoicePoll({
          params: { presentationId: PresentationId.make(999) },
          payload: { question: "Pick one", options: ["Yes", "No"] }
        })
        .pipe(Effect.flip)

      assert.strictEqual(error._tag, "PresentationNotFound")
    }))
})
