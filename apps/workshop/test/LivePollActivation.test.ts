import { assert, describe, it } from "@effect/vitest"
import { shouldActivatePoll } from "../slidev/components/livePollActivation.ts"

describe("<LivePoll> activation", () => {
  it("reaching the slide in the play view activates the Poll", () => {
    assert.isTrue(
      shouldActivatePoll({ renderContext: "slide", printMode: false })
    )
  })

  it("reaching the slide in the presenter view activates the Poll", () => {
    assert.isTrue(
      shouldActivatePoll({ renderContext: "presenter", printMode: false })
    )
  })

  it("the overview, the presenter's next-slide preview and other renderings never activate the Poll", () => {
    for (const renderContext of ["overview", "previewNext", "none"]) {
      assert.isFalse(
        shouldActivatePoll({ renderContext, printMode: false }),
        renderContext
      )
    }
  })

  it("printing or exporting the deck never activates the Poll", () => {
    // Slidev renders print and export pages with the "slide" render context.
    assert.isFalse(
      shouldActivatePoll({ renderContext: "slide", printMode: true })
    )
    assert.isFalse(
      shouldActivatePoll({ renderContext: "presenter", printMode: true })
    )
  })
})
