import { Action, ActionFailure } from "#domain/Action"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { Story } from "effect/ui/testing"
import { activeKey, now } from "../../../testing/Samples.ts"
import {
  CreateEmbedKey,
  EmbedKeysPageMessage,
  EmbedKeysPageNoDeps,
  RevokeEmbedKey
} from "./EmbedKeysPage.ts"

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
      s.send(EmbedKeysPageMessage.ClickedCreate()).expectExact(CreateEmbedKey)
      assert.deepStrictEqual(s.model.action, Action.Running())

      s.resolve(
        CreateEmbedKey,
        EmbedKeysPageMessage.SucceededCreateEmbedKey({ secret: "ek_secret" })
      )
      assert.deepStrictEqual(s.model.action, Action.Idle())
      assert.deepStrictEqual(s.model.maybeNewSecret, Option.some("ek_secret"))

      // Creating another hides the last secret while it runs.
      s.send(EmbedKeysPageMessage.ClickedCreate())
      assert.deepStrictEqual(s.model.maybeNewSecret, Option.none())
      s.resolve(
        CreateEmbedKey,
        EmbedKeysPageMessage.FailedCreateEmbedKey({ failure: offline })
      )
      assert.deepStrictEqual(
        s.model.action,
        Action.Failed({ failure: offline })
      )
      assert.deepStrictEqual(s.model.maybeNewSecret, Option.none())
    }))

  it.effect("revokes a key, keeping a secret just created on screen", () =>
    Effect.gen(function*() {
      const s = yield* embedKeys
      s.given((model) => ({
        ...model,
        maybeNewSecret: Option.some("ek_secret")
      }))
        .send(EmbedKeysPageMessage.ClickedRevoke({ embedKeyId: activeKey.id }))
        .expectExact(RevokeEmbedKey.make({ embedKeyId: activeKey.id }))
      assert.deepStrictEqual(s.model.action, Action.Running())

      s.resolve(RevokeEmbedKey, EmbedKeysPageMessage.SucceededRevokeEmbedKey())
      assert.deepStrictEqual(s.model.action, Action.Idle())
      assert.deepStrictEqual(s.model.maybeNewSecret, Option.some("ek_secret"))

      s.send(EmbedKeysPageMessage.ClickedRevoke({ embedKeyId: activeKey.id }))
        .resolve(
          RevokeEmbedKey,
          EmbedKeysPageMessage.FailedRevokeEmbedKey({ failure: offline })
        )
      assert.deepStrictEqual(
        s.model.action,
        Action.Failed({ failure: offline })
      )
    }))

  it("always settles, and only shows a secret a create returned", () => {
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
        [RevokeEmbedKey, {
          success: [
            EmbedKeysPageMessage.SucceededRevokeEmbedKey(),
            EmbedKeysPageMessage.FailedRevokeEmbedKey({ failure: offline })
          ]
        }]
      ],
      transition: ({ after, before, message }) =>
        EmbedKeysPageMessage.is("SucceededCreateEmbedKey")(message) ||
        Option.isNone(after.maybeNewSecret) ||
        Option.isSome(before.maybeNewSecret),
      invariant: (story) =>
        story.pending.length > 0 || !Action.is("Running")(story.model.action),
      depth: 5
    })
    assert.isAbove(states, 1)
  })
})
