import { ActionFailure } from "#domain"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { Component } from "effect/ui"
import { Story } from "effect/ui/testing"
import { evolve } from "effect/ui/UiStruct"
import { issuedWith } from "../../../testing/Pending.ts"
import { activeKey, now } from "../../../testing/Samples.ts"
import { CreateEmbedKey, RevokeEmbedKey } from "./commands.ts"
import { EmbedKeysPageMessage } from "./definition.ts"
import { EmbedKeysPageNoDeps } from "./EmbedKeysPage.ts"

const offline = ActionFailure.Refused({ message: "You are offline" })

const embedKeys = Effect.gen(function*() {
  const s = yield* Story.make(EmbedKeysPageNoDeps, {})

  return s.loaded("embedKeys", [activeKey]).loaded("presentations", [])
})

describe("EmbedKeysPage", () => {
  it.effect("follows the clock, to tell active keys from expired ones", () =>
    Effect.gen(function*() {
      const s = yield* embedKeys
      assert.deepStrictEqual(s.subscriptions, ["clock"])
      s.subscription("clock", EmbedKeysPageMessage.TickedClock({ now }))
      assert.deepStrictEqual(s.model.maybeNow, Option.some(now))
    }))

  it.effect("creates a key and shows its secret once", () =>
    Effect.gen(function*() {
      const s = yield* embedKeys
      s.send(EmbedKeysPageMessage.ClickedCreate())
        .expectExact(CreateEmbedKey)
        .resolve(
          CreateEmbedKey,
          EmbedKeysPageMessage.SucceededCreateEmbedKey({ secret: "ek_secret" })
        )
      assert.deepStrictEqual(s.model.maybeNewSecret, Option.some("ek_secret"))

      // Creating another hides the last secret while it runs.
      s.send(EmbedKeysPageMessage.ClickedCreate())
      assert.deepStrictEqual(s.model.maybeNewSecret, Option.none())
      s.resolve(
        CreateEmbedKey,
        EmbedKeysPageMessage.FailedCreateEmbedKey({ failure: offline })
      )
      assert.deepStrictEqual(s.model.maybeFailure, Option.some(offline))
      assert.deepStrictEqual(s.model.maybeNewSecret, Option.none())
    }))

  it.effect("revokes a key, keeping a secret just created on screen", () =>
    Effect.gen(function*() {
      const s = yield* embedKeys
      s.given(evolve({ maybeNewSecret: Option.some("ek_secret") }))
        .send(EmbedKeysPageMessage.ClickedRevoke({ embedKeyId: activeKey.id }))
        .expectExact(RevokeEmbedKey)
        .check(issuedWith({ embedKeyId: activeKey.id }))
        .resolve(RevokeEmbedKey, Component.noop)
      assert.deepStrictEqual(s.model.maybeFailure, Option.none())
      assert.deepStrictEqual(s.model.maybeNewSecret, Option.some("ek_secret"))

      s.send(EmbedKeysPageMessage.ClickedRevoke({ embedKeyId: activeKey.id }))
        .fail(RevokeEmbedKey, offline)
      assert.deepStrictEqual(s.model.maybeFailure, Option.some(offline))

      // The next action clears it.
      s.send(EmbedKeysPageMessage.ClickedCreate())
      assert.deepStrictEqual(s.model.maybeFailure, Option.none())
      s.resolve(
        CreateEmbedKey,
        EmbedKeysPageMessage.SucceededCreateEmbedKey({ secret: "ek_other" })
      )
    }))

  it("only shows a secret a create returned, whatever order the clicks and results come in", () => {
    const { states } = Story.explore(EmbedKeysPageNoDeps, {}, {
      messages: [
        EmbedKeysPageMessage.ClickedCreate(),
        EmbedKeysPageMessage.ClickedRevoke({ embedKeyId: activeKey.id })
      ],
      commands: [
        [CreateEmbedKey, {
          success: [
            EmbedKeysPageMessage.SucceededCreateEmbedKey({
              secret: "ek_secret"
            }),
            EmbedKeysPageMessage.FailedCreateEmbedKey({ failure: offline })
          ]
        }],
        [RevokeEmbedKey, { success: [Component.noop], error: [offline] }]
      ],
      transition: ({ after, before, message }) =>
        EmbedKeysPageMessage.is("SucceededCreateEmbedKey")(message) ||
        Option.isNone(after.maybeNewSecret) ||
        Option.isSome(before.maybeNewSecret),
      depth: 5
    })
    assert.isAbove(states, 1)
  })
})
