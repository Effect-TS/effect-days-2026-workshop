import { assert, describe, it } from "@effect/vitest"
import { livePollSnippet, PollId } from "@workshop/domain"

describe("<LivePoll> snippet", () => {
  it("names the app and the Poll", () => {
    assert.strictEqual(
      livePollSnippet("https://polls.example.com", PollId.make(12)),
      `<LivePoll app="https://polls.example.com" :poll="12" />`
    )
  })
})
