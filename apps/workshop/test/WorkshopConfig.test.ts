import { assert, describe, it } from "@effect/vitest"
import { ConfigProvider, Effect, Exit, Redacted } from "effect"
import * as WorkshopConfig from "../src/server/WorkshopConfig.ts"

const readConfig = (env: Record<string, string>) =>
  Effect.provide(
    WorkshopConfig.config,
    ConfigProvider.layer(ConfigProvider.fromUnknown(env))
  )

describe("Workshop config", () => {
  it.effect("outside alchemy dev a missing Join Code or cookie key fails instead of using the public default", () =>
    Effect.gen(function*() {
      const noJoinCode = yield* Effect.exit(
        readConfig({ PARTICIPANT_COOKIE_KEY: "secret-key" })
      )
      const noCookieKey = yield* Effect.exit(
        readConfig({ JOIN_CODE: "secret-code" })
      )

      assert.isTrue(Exit.isFailure(noJoinCode))
      assert.isTrue(Exit.isFailure(noCookieKey))
    }))

  it.effect("outside alchemy dev the configured values are used", () =>
    Effect.gen(function*() {
      const config = yield* readConfig({
        JOIN_CODE: "secret-code",
        PARTICIPANT_COOKIE_KEY: "secret-key"
      })

      assert.strictEqual(Redacted.value(config.joinCode), "secret-code")
      assert.strictEqual(
        Redacted.value(config.participantCookieKey),
        "secret-key"
      )
    }))

  it.effect("alchemy dev works with zero setup", () =>
    Effect.gen(function*() {
      const config = yield* readConfig({ ALCHEMY_DEV: "true" })

      assert.isAbove(Redacted.value(config.joinCode).length, 0)
      assert.isAbove(Redacted.value(config.participantCookieKey).length, 0)
    }))
})
