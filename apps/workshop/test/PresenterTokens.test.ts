import { assert, describe, it } from "@effect/vitest"
import { PresenterTokenId } from "@workshop/domain"
import { Duration, Effect } from "effect"
import { TestClock } from "effect/testing"
import * as TestApp from "./TestApp.ts"

describe("Presenter Tokens", () => {
  it.effect("a deck activates and closes its Poll with a new Presenter Token", () =>
    Effect.gen(function*() {
      const { makeDeckClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Ready?", ["Yes", "No"])

      const created = yield* facilitator.createPresenterToken()
      const { deck } = yield* makeDeckClient(created.secret)
      const activated = yield* deck.activatePoll({
        params: { pollId: poll.id }
      })
      const statusWhileActive = yield* TestApp.pollStatuses(facilitator)
      const closed = yield* deck.closePoll({ params: { pollId: poll.id } })

      assert.strictEqual(activated.status, "active")
      assert.deepStrictEqual(statusWhileActive, ["active"])
      assert.strictEqual(closed.status, "closed")
    }))

  it.effect("Deck control rejects a request without a Presenter Token or with an unknown one", () =>
    Effect.gen(function*() {
      const { makeClient, makeDeckClient, makeFacilitatorClient } =
        yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Ready?", ["Yes", "No"])
      yield* facilitator.createPresenterToken()

      const { deck: anonymous } = yield* makeClient
      const { deck: guesser } = yield* makeDeckClient("pt_not-a-real-key")
      const missing = yield* anonymous.activatePoll({
        params: { pollId: poll.id }
      }).pipe(Effect.flip)
      const unknown = yield* guesser.activatePoll({
        params: { pollId: poll.id }
      }).pipe(Effect.flip)
      const unknownClose = yield* guesser.closePoll({
        params: { pollId: poll.id }
      }).pipe(Effect.flip)

      assert.strictEqual(missing._tag, "Unauthorized")
      assert.strictEqual(unknown._tag, "Unauthorized")
      assert.strictEqual(unknownClose._tag, "Unauthorized")
      assert.deepStrictEqual(yield* TestApp.pollStatuses(facilitator), [
        "draft"
      ])
    }))

  it.effect("a Presenter Token stops working 24 hours after it was created", () =>
    Effect.gen(function*() {
      const { makeDeckClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Ready?", ["Yes", "No"])
      const created = yield* facilitator.createPresenterToken()
      const { deck } = yield* makeDeckClient(created.secret)

      yield* TestClock.adjust(Duration.hours(23))
      yield* deck.activatePoll({ params: { pollId: poll.id } })
      yield* TestClock.adjust(Duration.hours(1))
      const expired = yield* deck.closePoll({ params: { pollId: poll.id } })
        .pipe(Effect.flip)

      assert.strictEqual(expired._tag, "Unauthorized")
      assert.deepStrictEqual(yield* TestApp.pollStatuses(facilitator), [
        "active"
      ])
      assert.strictEqual(
        created.presenterToken.expiresAt - created.presenterToken.createdAt,
        Duration.toMillis(Duration.hours(24))
      )
    }))

  it.effect("a revoked Presenter Token stops working at once, and other tokens keep working", () =>
    Effect.gen(function*() {
      const { makeDeckClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Ready?", ["Yes", "No"])
      const leaked = yield* facilitator.createPresenterToken()
      const kept = yield* facilitator.createPresenterToken()

      const revoked = yield* facilitator.revokePresenterToken({
        params: { presenterTokenId: leaked.presenterToken.id }
      })
      const { deck: withLeaked } = yield* makeDeckClient(leaked.secret)
      const { deck: withKept } = yield* makeDeckClient(kept.secret)
      const rejected = yield* withLeaked.activatePoll({
        params: { pollId: poll.id }
      }).pipe(Effect.flip)
      const activated = yield* withKept.activatePoll({
        params: { pollId: poll.id }
      })

      assert.isNotNull(revoked.revokedAt)
      assert.strictEqual(rejected._tag, "Unauthorized")
      assert.strictEqual(activated.status, "active")
    }))

  it.effect("revoking a Presenter Token that doesn't exist fails", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()

      const error = yield* facilitator
        .revokePresenterToken({
          params: { presenterTokenId: PresenterTokenId.make(999) }
        })
        .pipe(Effect.flip)

      assert.strictEqual(error._tag, "PresenterTokenNotFound")
    }))

  it.effect("Facilitators list Presenter Tokens, newest first, without their secrets", () =>
    Effect.gen(function*() {
      const { makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const first = yield* facilitator.createPresenterToken()
      const second = yield* facilitator.createPresenterToken()
      yield* facilitator.revokePresenterToken({
        params: { presenterTokenId: first.presenterToken.id }
      })

      const keys = yield* facilitator.listPresenterTokens()

      assert.deepStrictEqual(
        keys.map((key) => ({ id: key.id, revoked: key.revokedAt !== null })),
        [
          { id: second.presenterToken.id, revoked: false },
          { id: first.presenterToken.id, revoked: true }
        ]
      )
      assert.notInclude(JSON.stringify(keys), first.secret)
      assert.notStrictEqual(first.secret, second.secret)
    }))

  it.effect("only Facilitators manage Presenter Tokens", () =>
    Effect.gen(function*() {
      const { makeClient, makeDeckClient, makeFacilitatorClient } =
        yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const created = yield* facilitator.createPresenterToken()
      const stranger = yield* TestApp.makeParticipant(makeClient)
      const deckClient = yield* makeDeckClient(created.secret)

      const fromParticipant = yield* stranger.facilitator.createPresenterToken()
        .pipe(
          Effect.flip
        )
      const listFromDeck = yield* deckClient.facilitator.listPresenterTokens()
        .pipe(
          Effect.flip
        )
      const revokeFromDeck = yield* deckClient.facilitator
        .revokePresenterToken({
          params: { presenterTokenId: created.presenterToken.id }
        })
        .pipe(Effect.flip)

      assert.strictEqual(fromParticipant._tag, "Unauthorized")
      assert.strictEqual(listFromDeck._tag, "Unauthorized")
      assert.strictEqual(revokeFromDeck._tag, "Unauthorized")
    }))

  it.effect("a deck reads the current Join Code with a valid Presenter Token and reflects updates", () =>
    Effect.gen(function*() {
      const { makeClient, makeDeckClient, makeFacilitatorClient } =
        yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const created = yield* facilitator.createPresenterToken()
      const { deck } = yield* makeDeckClient(created.secret)
      const { deck: anonymous } = yield* makeClient

      const initial = yield* deck.getJoinInfo()
      yield* facilitator.changeJoinCode({
        payload: { joinCode: "livorno-afternoon" }
      })
      const updated = yield* deck.getJoinInfo()
      const missing = yield* anonymous.getJoinInfo().pipe(Effect.flip)

      assert.strictEqual(initial.joinCode, TestApp.TEST_JOIN_CODE)
      assert.strictEqual(updated.joinCode, "livorno-afternoon")
      assert.strictEqual(missing._tag, "Unauthorized")
    }))
})
