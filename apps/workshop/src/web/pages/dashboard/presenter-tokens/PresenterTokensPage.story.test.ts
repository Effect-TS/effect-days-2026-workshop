import { ActionFailure } from "#domain"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { Component } from "effect/ui"
import { Story } from "effect/ui/testing"
import { evolve } from "effect/ui/UiStruct"
import { issuedWith } from "../../../testing/Pending.ts"
import { activeKey, now } from "../../../testing/Samples.ts"
import { CreatePresenterToken, RevokePresenterToken } from "./commands.ts"
import { PresenterTokensPageMessage } from "./definition.ts"
import { PresenterTokensPageNoDeps } from "./PresenterTokensPage.ts"

const offline = ActionFailure.Refused({ message: "You are offline" })

const presenterTokens = Effect.gen(function*() {
  const s = yield* Story.make(PresenterTokensPageNoDeps, {})

  return s.loaded("presenterTokens", [activeKey]).loaded("presentations", [])
})

describe("PresenterTokensPage", () => {
  it.effect("follows the clock, to tell active keys from expired ones", () =>
    Effect.gen(function*() {
      const s = yield* presenterTokens
      assert.deepStrictEqual(s.subscriptions, ["clock"])
      s.subscription("clock", PresenterTokensPageMessage.TickedClock({ now }))
      assert.deepStrictEqual(s.model.maybeNow, Option.some(now))
    }))

  it.effect("creates a token and shows its secret once", () =>
    Effect.gen(function*() {
      const s = yield* presenterTokens
      s.send(PresenterTokensPageMessage.ClickedCreate())
        .expectExact(CreatePresenterToken)
        .resolve(
          CreatePresenterToken,
          PresenterTokensPageMessage.SucceededCreatePresenterToken({
            secret: "pt_secret"
          })
        )
      assert.deepStrictEqual(s.model.maybeNewSecret, Option.some("pt_secret"))

      s.send(PresenterTokensPageMessage.ClickedCreate())
      assert.deepStrictEqual(s.model.maybeNewSecret, Option.none())
      s.resolve(
        CreatePresenterToken,
        PresenterTokensPageMessage.FailedCreatePresenterToken({
          failure: offline
        })
      )
      assert.deepStrictEqual(s.model.maybeFailure, Option.some(offline))
      assert.deepStrictEqual(s.model.maybeNewSecret, Option.none())
    }))

  it.effect("revokes a token, keeping a secret just created on screen", () =>
    Effect.gen(function*() {
      const s = yield* presenterTokens
      s.given(evolve({ maybeNewSecret: Option.some("pt_secret") }))
        .send(
          PresenterTokensPageMessage.ClickedRevoke({
            presenterTokenId: activeKey.id
          })
        )
        .expectExact(RevokePresenterToken)
        .check(issuedWith({ presenterTokenId: activeKey.id }))
        .resolve(RevokePresenterToken, Component.noop)
      assert.deepStrictEqual(s.model.maybeFailure, Option.none())
      assert.deepStrictEqual(s.model.maybeNewSecret, Option.some("pt_secret"))

      s.send(
        PresenterTokensPageMessage.ClickedRevoke({
          presenterTokenId: activeKey.id
        })
      )
        .fail(RevokePresenterToken, offline)
      assert.deepStrictEqual(s.model.maybeFailure, Option.some(offline))

      s.send(PresenterTokensPageMessage.ClickedCreate())
      assert.deepStrictEqual(s.model.maybeFailure, Option.none())
      s.resolve(
        CreatePresenterToken,
        PresenterTokensPageMessage.SucceededCreatePresenterToken({
          secret: "pt_other"
        })
      )
    }))

  it("only shows a secret a create returned, whatever order the clicks and results come in", () => {
    const { states } = Story.explore(PresenterTokensPageNoDeps, {}, {
      messages: [
        PresenterTokensPageMessage.ClickedCreate(),
        PresenterTokensPageMessage.ClickedRevoke({
          presenterTokenId: activeKey.id
        })
      ],
      commands: [
        [CreatePresenterToken, {
          success: [
            PresenterTokensPageMessage.SucceededCreatePresenterToken({
              secret: "pt_secret"
            }),
            PresenterTokensPageMessage.FailedCreatePresenterToken({
              failure: offline
            })
          ]
        }],
        [RevokePresenterToken, { success: [Component.noop], error: [offline] }]
      ],
      transition: ({ after, before, message }) =>
        PresenterTokensPageMessage.is("SucceededCreatePresenterToken")(
          message
        ) ||
        Option.isNone(after.maybeNewSecret) ||
        Option.isSome(before.maybeNewSecret),
      depth: 5
    })
    assert.isAbove(states, 1)
  })
})
