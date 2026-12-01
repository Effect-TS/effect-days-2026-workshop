import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import * as TestApp from "./TestApp.ts"

describe("Joining as a Participant", () => {
  it.effect("a device with the Join Code becomes a Participant and sees the waiting screen", () =>
    Effect.gen(function* () {
      const { makeClient } = yield* TestApp.makeApp
      const { participant } = yield* makeClient

      yield* participant.join({ payload: { joinCode: TestApp.TEST_JOIN_CODE } })
      const snapshot = yield* participant.getSnapshot()

      assert.isNull(snapshot.activePoll)
      assert.isNull(snapshot.response)
    })
  )

  it.effect("the Participant cookie is signed, HttpOnly, Secure, SameSite=Lax and lasts 24 hours", () =>
    Effect.gen(function* () {
      const { fetchRaw } = yield* TestApp.makeApp

      const response = yield* fetchRaw("/api/participant/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ joinCode: TestApp.TEST_JOIN_CODE })
      })
      const [cookie] = response.headers.getSetCookie()
      const attributes = cookie!
        .split(";")
        .slice(1)
        .map((attribute) => attribute.trim().toLowerCase())

      assert.include(attributes, "httponly")
      assert.include(attributes, "secure")
      assert.include(attributes, "samesite=lax")
      assert.include(attributes, "max-age=86400")
    })
  )

  it.effect("a wrong Join Code is refused and gives no Participant cookie", () =>
    Effect.gen(function* () {
      const { makeClient } = yield* TestApp.makeApp
      const { participant } = yield* makeClient

      const error = yield* participant.join({ payload: { joinCode: "not-the-code" } }).pipe(Effect.flip)
      const snapshotError = yield* participant.getSnapshot().pipe(Effect.flip)

      assert.strictEqual(error._tag, "InvalidJoinCode")
      assert.strictEqual(snapshotError._tag, "Unauthorized")
    })
  )

  it.effect("a missing Join Code is refused", () =>
    Effect.gen(function* () {
      const { makeClient } = yield* TestApp.makeApp
      const { participant } = yield* makeClient

      const error = yield* participant.join({ payload: { joinCode: "" } }).pipe(Effect.flip)

      assert.strictEqual(error._tag, "InvalidJoinCode")
    })
  )

  it.effect("a device that never joined is not a Participant", () =>
    Effect.gen(function* () {
      const { makeClient } = yield* TestApp.makeApp
      const { participant } = yield* makeClient

      const error = yield* participant.getSnapshot().pipe(Effect.flip)

      assert.strictEqual(error._tag, "Unauthorized")
    })
  )

  it.effect("a tampered Participant cookie is refused", () =>
    Effect.gen(function* () {
      const { fetchRaw } = yield* TestApp.makeApp

      const joined = yield* fetchRaw("/api/participant/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ joinCode: TestApp.TEST_JOIN_CODE })
      })
      const [pair] = joined.headers.getSetCookie()[0]!.split(";")
      const [name, value] = pair!.split("=")
      const tampered = `${name}=x${value!.slice(1)}`
      const response = yield* fetchRaw("/api/participant/snapshot", { headers: { cookie: tampered } })

      assert.strictEqual(response.status, 401)
    })
  )

  it.effect("a Participant stays joined for 24 hours and no longer", () =>
    Effect.gen(function* () {
      const { makeClient } = yield* TestApp.makeApp
      const { participant } = yield* makeClient
      yield* participant.join({ payload: { joinCode: TestApp.TEST_JOIN_CODE } })

      yield* TestClock.adjust("1439 minutes")
      const beforeExpiry = yield* participant.getSnapshot()
      yield* TestClock.adjust("2 minutes")
      const afterExpiry = yield* participant.getSnapshot().pipe(Effect.flip)

      assert.isNull(beforeExpiry.activePoll)
      assert.strictEqual(afterExpiry._tag, "Unauthorized")
    })
  )
})
