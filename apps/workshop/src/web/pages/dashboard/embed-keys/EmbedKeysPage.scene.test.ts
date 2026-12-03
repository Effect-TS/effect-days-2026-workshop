import { ActionFailure } from "#domain"
import { describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { issuedWith } from "../../../testing/Pending.ts"
import { activeKey, now, revokedKey } from "../../../testing/Samples.ts"
import { CreateEmbedKey, RevokeEmbedKey } from "./commands.ts"
import { EmbedKeysPageMessage } from "./definition.ts"
import { EmbedKeysPageNoDeps } from "./EmbedKeysPage.ts"

const create = HtmlLocator.role("button", { name: "Create Embed Key" })
const row = (id: number) =>
  HtmlLocator.role("row", { name: new RegExp(`#${id}`) })

const embedKeys = Effect.gen(function*() {
  const s = yield* HtmlScene.make(EmbedKeysPageNoDeps, {})

  return s.loaded("embedKeys", [activeKey, revokedKey])
    .loaded("presentations", [])
    .subscription("clock", EmbedKeysPageMessage.TickedClock({ now }))
})

describe("EmbedKeysPage", () => {
  it.effect("lists each key's status, with Revoke only for an active one", () =>
    Effect.gen(function*() {
      const s = yield* embedKeys
      s.expect(Locator.inside(row(activeKey.id), Locator.text("Active")))
        .toExist()
        .expect(Locator.inside(row(revokedKey.id), Locator.text("Revoked")))
        .toExist()
        .expect(HtmlLocator.role("button", { name: "Revoke" })).toHaveCount(1)
    }))

  it.effect("shows an expired key as expired once the clock passes it", () =>
    Effect.gen(function*() {
      const s = yield* embedKeys
      s.subscription(
        "clock",
        EmbedKeysPageMessage.TickedClock({ now: activeKey.expiresAt })
      )
        .expect(Locator.inside(row(activeKey.id), Locator.text("Expired")))
        .toExist()
        .expect(HtmlLocator.role("button", { name: "Revoke" })).toBeAbsent()
    }))

  it.effect("shows a new key's secret once, in a read-only field", () =>
    Effect.gen(function*() {
      const s = yield* embedKeys
      const secret = HtmlLocator.role("textbox", { name: "New Embed Key" })
      s.click(create)
        .expectExact(CreateEmbedKey)
        .expect(create).toBeDisabled()
        .resolve(
          CreateEmbedKey,
          EmbedKeysPageMessage.SucceededCreateEmbedKey({ secret: "ek_secret" })
        )
        .expect(Locator.text("Copy this key now. It won't be shown again."))
        .toExist()
        .expect(secret).toHaveValue("ek_secret")
        .expect(secret).toHaveAttribute("readonly", "")
    }))

  it.effect("revokes a key and shows why it failed", () =>
    Effect.gen(function*() {
      const s = yield* embedKeys
      s.click(HtmlLocator.role("button", { name: "Revoke" }))
        .expectExact(RevokeEmbedKey)
        .check(issuedWith({ embedKeyId: activeKey.id }))
        .expect(create).toBeDisabled()
        .expect(HtmlLocator.role("button", { name: "Revoke" })).toBeDisabled()
        .fail(RevokeEmbedKey, ActionFailure.Refused({ message: "Not found" }))
        .expect(HtmlLocator.role("alert")).toHaveText("Not found")
        .expect(create).toBeDisabled(false)
    }))

  it.effect("says when there are no keys", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(EmbedKeysPageNoDeps, {})
      s.loaded("embedKeys", []).loaded("presentations", [])
        .expect(Locator.text("No Embed Keys yet.")).toExist()
    }))
})
