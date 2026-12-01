import { assert, describe, it } from "@effect/vitest"
import { STAND_IN_FACILITATOR_COOKIE } from "@workshop/domain"
import { ConfigProvider, Effect, Layer } from "effect"
import * as FacilitatorIdentity from "../src/server/FacilitatorIdentity.ts"
import * as TestAccess from "./TestAccess.ts"
import * as TestApp from "./TestApp.ts"

const configuredIdentity = (env: Record<string, string>) =>
  FacilitatorIdentity.FacilitatorIdentityLayer.pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(env)))
  )

describe("Facilitator identity", () => {
  it.effect("Facilitator endpoints reject a client with no Facilitator identity", () =>
    Effect.gen(function* () {
      const { makeClient } = yield* TestApp.makeApp
      const stranger = yield* makeClient

      const listError = yield* stranger.facilitator.listPresentations().pipe(Effect.flip)
      const createError = yield* stranger.facilitator
        .createPresentation({ payload: { title: "Sneaky" } })
        .pipe(Effect.flip)

      assert.strictEqual(listError._tag, "Unauthorized")
      assert.strictEqual(createError._tag, "Unauthorized")
    })
  )

  it.effect("a blank stand-in email is not a Facilitator", () =>
    Effect.gen(function* () {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const blank = yield* makeFacilitatorClient("   ")

      const error = yield* blank.facilitator.listPresentations().pipe(Effect.flip)

      assert.strictEqual(error._tag, "Unauthorized")
    })
  )

  it.effect("the configured identity is Cloudflare Access unless alchemy dev turns the stand-in on", () =>
    Effect.gen(function* () {
      const { makeFacilitatorClient } = yield* TestApp.makeAppWith({
        identity: configuredIdentity({
          CLOUDFLARE_ACCESS_TEAM_DOMAIN: "effect-days.cloudflareaccess.com",
          CLOUDFLARE_ACCESS_AUD: "workshop-facilitators-aud"
        })
      })
      const pretender = yield* makeFacilitatorClient()

      const error = yield* pretender.facilitator.listPresentations().pipe(Effect.flip)

      assert.strictEqual(error._tag, "Unauthorized")
    })
  )

  it.effect("alchemy dev turns the stand-in identity on", () =>
    Effect.gen(function* () {
      const { makeFacilitatorClient } = yield* TestApp.makeAppWith({
        identity: configuredIdentity({ ALCHEMY_DEV: "true" })
      })
      const facilitator = yield* makeFacilitatorClient()

      const presentations = yield* facilitator.facilitator.listPresentations()

      assert.deepStrictEqual(presentations, [])
    })
  )

  // Browsers can't add headers to a WebSocket upgrade, so in local dev the
  // Presenter View's live socket signs in with a cookie instead.
  it.effect("the stand-in identity also trusts the stand-in cookie", () =>
    Effect.gen(function* () {
      const { fetchRaw, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const presentation = yield* facilitator.createPresentation({ payload: { title: "Effect Days" } })

      const response = yield* fetchRaw(`/api/live/presentations/${presentation.id}`, {
        headers: { upgrade: "websocket", cookie: `${STAND_IN_FACILITATOR_COOKIE}=facilitator%40localhost` }
      })

      assert.notStrictEqual(response.status, 401)
    })
  )

  it.live("Cloudflare Access ignores the stand-in cookie", () =>
    Effect.gen(function* () {
      const access = yield* TestAccess.makeTeam
      const { fetchRaw } = yield* TestApp.makeAppWith({ identity: access.identity })

      const response = yield* fetchRaw("/api/facilitator/presentations", {
        headers: { cookie: `${STAND_IN_FACILITATOR_COOKIE}=facilitator%40example.com` }
      })

      assert.strictEqual(response.status, 401)
    })
  )
})
