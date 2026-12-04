import { assert, describe, it } from "@effect/vitest"
import {
  DASHBOARD_PATH,
  JOIN_PATH,
  joinUrl,
  NEW_PRESENTATION_PATH,
  PARTICIPANTS_PATH,
  POLL_PATH,
  PollId,
  PresentationId,
  presentationPath,
  PRESENTER_TOKENS_PATH,
  presentPath,
  resultsPath
} from "@workshop/domain"
import { Option } from "effect"
import { AppRoute } from "../src/web/routes.ts"

const presentationId = PresentationId.make(7)
const pollId = PollId.make(12)

const parsed = (url: string) => Option.getOrThrow(AppRoute.parse(url))

describe("Routes", () => {
  it("print the page paths the server and the decks use", () => {
    assert.strictEqual(AppRoute.Dashboard.href(), DASHBOARD_PATH)
    assert.strictEqual(AppRoute.Participants.href(), PARTICIPANTS_PATH)
    assert.strictEqual(AppRoute.PresenterTokens.href(), PRESENTER_TOKENS_PATH)
    assert.strictEqual(AppRoute.Join.href(), JOIN_PATH)
    assert.strictEqual(AppRoute.Poll.href(), POLL_PATH)
    assert.strictEqual(
      AppRoute.Dashboard.href({ search: { presentation: presentationId } }),
      presentationPath(presentationId)
    )
    assert.strictEqual(
      AppRoute.Present.href({ params: { presentationId } }),
      presentPath(presentationId)
    )
    assert.strictEqual(
      AppRoute.Results.href({ params: { pollId } }),
      resultsPath(pollId)
    )
  })

  it("parse the page paths the server and the decks use", () => {
    assert.deepStrictEqual(
      parsed(presentationPath(presentationId)),
      AppRoute.Dashboard({ search: { presentation: presentationId } })
    )
    assert.deepStrictEqual(
      parsed(NEW_PRESENTATION_PATH),
      AppRoute.Dashboard({ search: { new: true } })
    )
    assert.deepStrictEqual(
      parsed(presentPath(presentationId)),
      AppRoute.Present({ params: { presentationId } })
    )
    assert.deepStrictEqual(
      parsed(resultsPath(pollId)),
      AppRoute.Results({ params: { pollId } })
    )
    assert.deepStrictEqual(
      parsed(joinUrl("", "Effect Days")),
      AppRoute.Join({ search: { code: "Effect Days" } })
    )
  })

  it("send any other path to the Dashboard", () => {
    for (
      const url of [
        "/",
        "/nope",
        "/dashboard/nope",
        "/dashboard/polls/abc/results"
      ]
    ) {
      const resolved = Option.getOrThrow(AppRoute.resolve(url))
      assert.deepStrictEqual(resolved.route, AppRoute.Dashboard())
      assert.isTrue(resolved.redirected)
    }
  })
})
