import { assert, describe, it } from "@effect/vitest"
import { ConfigProvider, Effect, Layer } from "effect"
import * as FacilitatorIdentity from "../src/server/FacilitatorIdentity.ts"
import * as TestApp from "./TestApp.ts"

const configuredIdentity = (env: Record<string, string>) =>
  FacilitatorIdentity.FacilitatorIdentityLayer.pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(env)))
  )

describe("Facilitator identity", () => {
  it.effect("Facilitator endpoints reject a client with no Facilitator identity", () =>
    Effect.gen(function*() {
      const { makeClient } = yield* TestApp.makeApp
      const stranger = yield* makeClient

      const listError = yield* stranger.facilitator.listPresentations().pipe(
        Effect.flip
      )
      const createError = yield* stranger.facilitator
        .createPresentation({ payload: { title: "Sneaky" } })
        .pipe(Effect.flip)

      assert.strictEqual(listError._tag, "Unauthorized")
      assert.strictEqual(createError._tag, "Unauthorized")
    }))

  it.effect("a blank stand-in email is not a Facilitator", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const blank = yield* makeFacilitatorClient("   ")

      const error = yield* blank.facilitator.listPresentations().pipe(
        Effect.flip
      )

      assert.strictEqual(error._tag, "Unauthorized")
    }))

  it.effect("the configured identity is Cloudflare Access unless alchemy dev turns the stand-in on", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeAppWith({
        identity: configuredIdentity({
          CLOUDFLARE_ACCESS_TEAM_DOMAIN: "effect-days.cloudflareaccess.com",
          CLOUDFLARE_ACCESS_AUD: "workshop-facilitators-aud"
        })
      })
      const pretender = yield* makeFacilitatorClient()

      const error = yield* pretender.facilitator.listPresentations().pipe(
        Effect.flip
      )

      assert.strictEqual(error._tag, "Unauthorized")
    }))

  it.effect("alchemy dev turns the stand-in identity on", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeAppWith({
        identity: configuredIdentity({ ALCHEMY_DEV: "true" })
      })
      const facilitator = yield* makeFacilitatorClient()

      const presentations = yield* facilitator.facilitator.listPresentations()

      assert.deepStrictEqual(presentations, [])
    }))
})
