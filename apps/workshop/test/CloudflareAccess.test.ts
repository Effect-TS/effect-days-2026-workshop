import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import * as TestAccess from "./TestAccess.ts"
import * as TestApp from "./TestApp.ts"

describe("Facilitator identity through Cloudflare Access", () => {
  it.live("a valid Access JWT for the application signs the Facilitator in", () =>
    Effect.gen(function*() {
      const access = yield* TestAccess.makeTeam
      const { makeAccessClient } = yield* TestApp.makeAppWith({
        identity: access.identity
      })
      const token = yield* access.signToken({
        email: "facilitator@example.com"
      })
      const facilitator = yield* makeAccessClient(token)

      const created = yield* facilitator.facilitator.createPresentation({
        payload: { title: "Effect Days" }
      })
      const presentations = yield* facilitator.facilitator.listPresentations()

      assert.deepStrictEqual(
        presentations.map((presentation) => presentation.title),
        [created.title]
      )
    }))

  it.live("an expired Access JWT is not a Facilitator", () =>
    Effect.gen(function*() {
      const access = yield* TestAccess.makeTeam
      const { makeAccessClient } = yield* TestApp.makeAppWith({
        identity: access.identity
      })
      const token = yield* access.signToken({
        email: "facilitator@example.com",
        expiresInSeconds: -60
      })
      const client = yield* makeAccessClient(token)

      const error = yield* client.facilitator.listPresentations().pipe(
        Effect.flip
      )

      assert.strictEqual(error._tag, "Unauthorized")
    }))

  it.live("an Access JWT for another application is not a Facilitator", () =>
    Effect.gen(function*() {
      const access = yield* TestAccess.makeTeam
      const { makeAccessClient } = yield* TestApp.makeAppWith({
        identity: access.identity
      })
      const token = yield* access.signToken({
        email: "facilitator@example.com",
        audience: "some-other-app"
      })
      const client = yield* makeAccessClient(token)

      const error = yield* client.facilitator.listPresentations().pipe(
        Effect.flip
      )

      assert.strictEqual(error._tag, "Unauthorized")
    }))

  it.live("an Access JWT not signed by the team's keys is not a Facilitator", () =>
    Effect.gen(function*() {
      const access = yield* TestAccess.makeTeam
      const { makeAccessClient } = yield* TestApp.makeAppWith({
        identity: access.identity
      })
      const token = yield* access.signToken({
        email: "facilitator@example.com",
        signedByStranger: true
      })
      const client = yield* makeAccessClient(token)

      const error = yield* client.facilitator.createPresentation({
        payload: { title: "Forged" }
      }).pipe(Effect.flip)

      assert.strictEqual(error._tag, "Unauthorized")
    }))

  it.live("a Participant without an Access JWT is rejected, even with the stand-in header", () =>
    Effect.gen(function*() {
      const access = yield* TestAccess.makeTeam
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeAppWith({
        identity: access.identity
      })
      const participant = yield* TestApp.makeParticipant(makeClient)
      const pretender = yield* makeFacilitatorClient("facilitator@example.com")

      const participantError = yield* participant.facilitator
        .listPresentations().pipe(Effect.flip)
      const pretenderError = yield* pretender.facilitator
        .createPresentation({ payload: { title: "Sneaky" } })
        .pipe(Effect.flip)

      assert.strictEqual(participantError._tag, "Unauthorized")
      assert.strictEqual(pretenderError._tag, "Unauthorized")
    }))
})
