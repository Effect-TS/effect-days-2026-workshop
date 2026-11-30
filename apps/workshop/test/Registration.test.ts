import { assert, it } from "@effect/vitest"
import { Effect } from "effect"
import * as TestApp from "./TestApp.ts"

it.effect("Registration starts closed and refuses new attendees", () =>
  Effect.gen(function* () {
    const { makeClient } = yield* TestApp.makeApp()
    const attendee = yield* makeClient

    const err = yield* Effect.flip(
      attendee.auth.register({
        payload: { joinCode: TestApp.TEST_JOIN_CODE, displayName: "Ada" }
      })
    )

    assert.strictEqual(err._tag, "RegistrationClosed")
  })
)

it.effect("Facilitator signs in with secret, opens and closes Registration, and is never counted", () =>
  Effect.gen(function* () {
    const { makeClient } = yield* TestApp.makeApp()
    const facilitator = yield* makeClient
    const stranger = yield* makeClient

    const badSecret = yield* Effect.flip(stranger.auth.facilitatorSignIn({ payload: { secret: "wrong-secret" } }))
    assert.strictEqual(badSecret._tag, "InvalidFacilitatorSecret")

    const unauthStatus = yield* Effect.flip(stranger.registration.status())
    assert.strictEqual(unauthStatus._tag, "Unauthorized")

    const signedIn = yield* facilitator.auth.facilitatorSignIn({
      payload: { secret: TestApp.TEST_FACILITATOR_SECRET }
    })
    assert.strictEqual(signedIn.role, "facilitator")

    const me = yield* facilitator.auth.me()
    assert.strictEqual(me.role, "facilitator")

    const initial = yield* facilitator.registration.status()
    assert.strictEqual(initial.isOpen, false)
    assert.strictEqual(initial.participantCount, 0)
    assert.strictEqual(initial.joinCode, TestApp.TEST_JOIN_CODE)

    const opened = yield* facilitator.registration.setOpen({ payload: { isOpen: true } })
    assert.strictEqual(opened.isOpen, true)

    const closed = yield* facilitator.registration.setOpen({ payload: { isOpen: false } })
    assert.strictEqual(closed.isOpen, false)
  })
)

it.effect("attendee registers with Join Code, gets a session, and wrong Join Code is refused", () =>
  Effect.gen(function* () {
    const { makeClient } = yield* TestApp.makeApp()
    const facilitator = yield* makeClient
    const attendee = yield* makeClient
    const wrongCodeAttendee = yield* makeClient

    yield* facilitator.auth.facilitatorSignIn({ payload: { secret: TestApp.TEST_FACILITATOR_SECRET } })
    yield* facilitator.registration.setOpen({ payload: { isOpen: true } })

    const badCode = yield* Effect.flip(
      wrongCodeAttendee.auth.register({ payload: { joinCode: "wrong", displayName: "Bob" } })
    )
    assert.strictEqual(badCode._tag, "InvalidJoinCode")

    const participant = yield* attendee.auth.register({
      payload: { joinCode: TestApp.TEST_JOIN_CODE, displayName: "  Ada Lovelace  " }
    })
    assert.strictEqual(participant.role, "participant")
    assert.strictEqual(participant.displayName, "Ada Lovelace")

    const me = yield* attendee.auth.me()
    assert.strictEqual(me.role, "participant")
    if (me.role === "participant") {
      assert.strictEqual(me.id, participant.id)
      assert.strictEqual(me.displayName, "Ada Lovelace")
    }

    const forbiddenStatus = yield* Effect.flip(attendee.registration.status())
    assert.strictEqual(forbiddenStatus._tag, "Forbidden")

    const forbiddenToggle = yield* Effect.flip(attendee.registration.setOpen({ payload: { isOpen: false } }))
    assert.strictEqual(forbiddenToggle._tag, "Forbidden")

    const status = yield* facilitator.registration.status()
    assert.strictEqual(status.participantCount, 1)

    yield* attendee.auth.signOut()
    const afterSignOut = yield* Effect.flip(attendee.auth.me())
    assert.strictEqual(afterSignOut._tag, "Unauthorized")
  })
)

it.effect("Participant generates a single-use Transfer Code and redeems it on another device after close", () =>
  Effect.gen(function* () {
    const { makeClient } = yield* TestApp.makeApp()
    const facilitator = yield* makeClient
    const phone = yield* makeClient
    const laptop = yield* makeClient
    const thirdDevice = yield* makeClient

    yield* facilitator.auth.facilitatorSignIn({ payload: { secret: TestApp.TEST_FACILITATOR_SECRET } })
    yield* facilitator.registration.setOpen({ payload: { isOpen: true } })

    const registered = yield* phone.auth.register({
      payload: { joinCode: TestApp.TEST_JOIN_CODE, displayName: "Grace Hopper" }
    })

    // Close registration before transferring to laptop
    yield* facilitator.registration.setOpen({ payload: { isOpen: false } })

    const transfer = yield* phone.auth.createTransferCode()
    assert.isTrue(transfer.code.includes("-"))

    // Redeem with lowercase and spaces to verify normalization
    const redeemed = yield* laptop.auth.redeemTransferCode({
      payload: { code: ` ${transfer.code.toLowerCase().replace("-", " ")} ` }
    })
    assert.strictEqual(redeemed.id, registered.id)
    assert.strictEqual(redeemed.displayName, "Grace Hopper")

    const laptopMe = yield* laptop.auth.me()
    assert.strictEqual(laptopMe.role, "participant")
    if (laptopMe.role === "participant") {
      assert.strictEqual(laptopMe.id, registered.id)
    }

    // Reusing the same code fails
    const reused = yield* Effect.flip(thirdDevice.auth.redeemTransferCode({ payload: { code: transfer.code } }))
    assert.strictEqual(reused._tag, "InvalidTransferCode")

    // Invalid code fails
    const invalid = yield* Effect.flip(thirdDevice.auth.redeemTransferCode({ payload: { code: "XXXX-YYYY" } }))
    assert.strictEqual(invalid._tag, "InvalidTransferCode")

    // Participant count is still 1
    const status = yield* facilitator.registration.status()
    assert.strictEqual(status.participantCount, 1)
  })
)

it.effect("Participant updates Display Name, duplicates are allowed, and invalid names are rejected", () =>
  Effect.gen(function* () {
    const { makeClient } = yield* TestApp.makeApp()
    const facilitator = yield* makeClient
    const first = yield* makeClient
    const second = yield* makeClient

    yield* facilitator.auth.facilitatorSignIn({ payload: { secret: TestApp.TEST_FACILITATOR_SECRET } })
    yield* facilitator.registration.setOpen({ payload: { isOpen: true } })

    yield* first.auth.register({ payload: { joinCode: TestApp.TEST_JOIN_CODE, displayName: "Alex" } })
    yield* second.auth.register({ payload: { joinCode: TestApp.TEST_JOIN_CODE, displayName: "Alex" } })

    const updated = yield* first.auth.updateDisplayName({ payload: { displayName: "Alex M." } })
    assert.strictEqual(updated.displayName, "Alex M.")

    const blank = yield* Effect.flip(first.auth.updateDisplayName({ payload: { displayName: "   " } }))
    assert.strictEqual(blank._tag, "InvalidDisplayName")

    const tooLong = yield* Effect.flip(first.auth.updateDisplayName({ payload: { displayName: "a".repeat(61) } }))
    assert.strictEqual(tooLong._tag, "InvalidDisplayName")

    // Facilitators cannot update a Display Name
    const facilitatorEdit = yield* Effect.flip(facilitator.auth.updateDisplayName({ payload: { displayName: "Host" } }))
    assert.strictEqual(facilitatorEdit._tag, "Forbidden")
  })
)
