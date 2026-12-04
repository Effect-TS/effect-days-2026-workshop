import { ActionFailure } from "#domain"
import { describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { issuedWith } from "../../../testing/Pending.ts"
import { activeKey, now, revokedKey } from "../../../testing/Samples.ts"
import {
  CreatePresenterToken,
  PresenterTokensPageMessage,
  PresenterTokensPageNoDeps,
  RevokePresenterToken
} from "./PresenterTokensPage.ts"

const create = HtmlLocator.role("button", { name: "Create Presenter Token" })
const row = (id: number) =>
  HtmlLocator.role("row", { name: new RegExp(`#${id}`) })

const presenterTokens = Effect.gen(function*() {
  const scene = yield* HtmlScene.make(PresenterTokensPageNoDeps, {})

  return scene.loaded("presenterTokens", [activeKey, revokedKey])
    .loaded("presentations", [])
    .subscription("clock", PresenterTokensPageMessage.TickedClock({ now }))
})

describe("PresenterTokensPage", () => {
  it.effect("lists each key's status, with Revoke only for an active one", () =>
    Effect.gen(function*() {
      const scene = yield* presenterTokens
      scene.expect(Locator.inside(row(activeKey.id), Locator.text("Active")))
        .toExist()
        .expect(Locator.inside(row(revokedKey.id), Locator.text("Revoked")))
        .toExist()
        .expect(HtmlLocator.role("button", { name: "Revoke" })).toHaveCount(1)
    }))

  it.effect("shows an expired key as expired once the clock passes it", () =>
    Effect.gen(function*() {
      const scene = yield* presenterTokens
      scene.subscription(
        "clock",
        PresenterTokensPageMessage.TickedClock({ now: activeKey.expiresAt })
      )
        .expect(Locator.inside(row(activeKey.id), Locator.text("Expired")))
        .toExist()
        .expect(HtmlLocator.role("button", { name: "Revoke" })).toBeAbsent()
    }))

  it.effect("shows a new key's secret once, in a read-only field", () =>
    Effect.gen(function*() {
      const scene = yield* presenterTokens
      const secret = HtmlLocator.role("textbox", {
        name: "New Presenter Token"
      })
      scene.click(create)
        .expectExact(CreatePresenterToken)
        .expect(create).toBeDisabled()
        .resolve(
          CreatePresenterToken,
          PresenterTokensPageMessage.SucceededCreatePresenterToken({
            secret: "pt_secret"
          })
        )
        .expect(Locator.text("Copy this key now. It won't be shown again."))
        .toExist()
        .expect(secret).toHaveValue("pt_secret")
        .expect(secret).toHaveAttribute("readonly", "")
    }))

  it.effect("revokes a key and shows why it failed", () =>
    Effect.gen(function*() {
      const scene = yield* presenterTokens
      scene.click(HtmlLocator.role("button", { name: "Revoke" }))
        .expectExact(RevokePresenterToken)
        .check(issuedWith({ presenterTokenId: activeKey.id }))
        .expect(create).toBeDisabled()
        .expect(HtmlLocator.role("button", { name: "Revoke" })).toBeDisabled()
        .fail(
          RevokePresenterToken,
          ActionFailure.Refused({ message: "Not found" })
        )
        .expect(HtmlLocator.role("alert")).toHaveText("Not found")
        .expect(create).toBeDisabled(false)
    }))

  it.effect("says when there are no keys", () =>
    Effect.gen(function*() {
      const scene = yield* HtmlScene.make(PresenterTokensPageNoDeps, {})
      scene.loaded("presenterTokens", []).loaded("presentations", [])
        .expect(Locator.text("No Presenter Tokens yet.")).toExist()
    }))
})
