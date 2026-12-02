import { assert, describe, it } from "@effect/vitest"
import { Duration, Effect, Option, type Tracer } from "effect"
import { HttpServerRequest } from "effect/http"
import { TestClock } from "effect/testing"
import { BATCH_WINDOW } from "../src/server/LiveUpdates.ts"
import { PARTICIPANT_COOKIE } from "../src/server/ParticipantIdentity.ts"
import { Attr, isOtlpProxyRequest, queryTraceparent, serverSpanName } from "../src/server/Telemetry.ts"
import * as TestAccess from "./TestAccess.ts"
import * as TestApp from "./TestApp.ts"

describe("Telemetry", () => {
  it.effect("server spans are named by route template, never by raw ids", () =>
    Effect.gen(function* () {
      const spans: Array<Tracer.NativeSpan> = []
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeAppWith({ spans })
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", ["Tabs", "Spaces"])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })

      yield* ada.participant.respond({ params: { pollId: poll.id }, payload: { optionId: poll.options[0]!.id } })

      const serverNames = spans.filter((span) => span.kind === "server").map((span) => span.name)
      assert.include(serverNames, "PUT /api/participant/polls/:pollId/response")
      assert.include(serverNames, "POST /api/facilitator/polls/:pollId/activate")
      assert.isFalse(serverNames.some((name) => name.includes(String(poll.id))))
    })
  )

  it("names live and proxy routes, and reads a socket's traceparent from its query only when it has no header", () => {
    const traceparent = "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01"
    const upgrade = { upgrade: "websocket" }

    assert.strictEqual(serverSpanName(requestTo("/api/live/polls/42?traceparent=x")), "GET /api/live/polls/:pollId")
    assert.strictEqual(serverSpanName(requestTo("/api/nowhere")), "GET")
    assert.isTrue(isOtlpProxyRequest(requestTo("/api/otlp/v1/traces")))
    assert.isFalse(isOtlpProxyRequest(requestTo("/api/otlpx")))
    assert.deepStrictEqual(
      queryTraceparent(requestTo(`/api/live/participant?traceparent=${traceparent}`, upgrade)),
      Option.some(traceparent)
    )
    assert.isTrue(Option.isNone(queryTraceparent(requestTo(`/api/live/participant?traceparent=${traceparent}`))))
    assert.isTrue(Option.isNone(queryTraceparent(requestTo("/api/live/participant?traceparent=bogus", upgrade))))
    assert.isTrue(
      Option.isNone(
        queryTraceparent(requestTo(`/api/live/participant?traceparent=${traceparent}`, { ...upgrade, traceparent }))
      )
    )
  })

  it.effect("Room spans carry the actor, ids and revision, and expected failures record their outcome", () =>
    Effect.gen(function* () {
      const spans: Array<Tracer.NativeSpan> = []
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeAppWith({ spans })
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", ["Tabs", "Spaces"])
      yield* ada.participant
        .respond({ params: { pollId: poll.id }, payload: { optionId: poll.options[0]!.id } })
        .pipe(Effect.flip)
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })

      yield* ada.participant.respond({ params: { pollId: poll.id }, payload: { optionId: poll.options[0]!.id } })
      yield* ada.participant.respond({ params: { pollId: poll.id }, payload: { optionId: poll.options[1]!.id } })

      const [refused, first, second] = named(spans, "WorkshopRoom.respond")
      assert.strictEqual(refused!.attributes.get(Attr.outcome), "PollNotActive")
      assert.strictEqual(refused!.status._tag === "Ended" && refused!.status.exit._tag, "Failure")
      for (const span of [first!, second!]) {
        assert.strictEqual(span.attributes.get(Attr.actor), "participant")
        assert.isString(span.attributes.get(Attr.participantId))
        assert.strictEqual(span.attributes.get(Attr.pollId), poll.id)
        assert.strictEqual(span.attributes.get(Attr.pollKind), "multipleChoice")
        assert.isNumber(span.attributes.get(Attr.revision))
        assert.isUndefined(span.attributes.get(Attr.outcome))
      }
      assert.strictEqual(first!.attributes.get(Attr.responseReplaced), false)
      assert.strictEqual(second!.attributes.get(Attr.responseReplaced), true)
      assert.deepStrictEqual(
        first!.events.map(([name]) => name),
        ["response.stored"]
      )

      const [activate] = named(spans, "WorkshopRoom.activatePoll")
      assert.strictEqual(activate!.attributes.get(Attr.actor), "facilitator")
      assert.match(String(activate!.attributes.get(Attr.facilitatorId)), /^[0-9a-f]{12}$/)
      assert.strictEqual(activate!.attributes.get(Attr.pollStatusFrom), "draft")
      assert.strictEqual(activate!.attributes.get(Attr.pollStatusTo), "active")
      assert.include(
        activate!.events.map(([name]) => name),
        "poll.activated"
      )
      assert.isFalse(
        spans.some((span) => [...span.attributes.values()].some((value) => value === TestApp.FACILITATOR_EMAIL))
      )
    })
  )

  it.effect("the Participant gate records why a cookie was refused", () =>
    Effect.gen(function* () {
      const spans: Array<Tracer.NativeSpan> = []
      const { fetchRaw, makeClient } = yield* TestApp.makeAppWith({ spans })
      const ada = yield* TestApp.makeParticipant(makeClient)

      yield* fetchRaw("/api/participant/snapshot")
      yield* fetchRaw("/api/participant/snapshot", { headers: { cookie: `${PARTICIPANT_COOKIE}=not-a-cookie` } })
      yield* fetchRaw("/api/participant/snapshot", {
        headers: { cookie: `${PARTICIPANT_COOKIE}=someone.99999999999999.AAAA` }
      })
      yield* TestClock.adjust(Duration.hours(25))
      const expired = yield* ada.participant.getSnapshot().pipe(Effect.flip)

      assert.strictEqual(expired._tag, "Unauthorized")
      // Joining reads an existing cookie without the gate, so the first span is the missing cookie.
      assert.deepStrictEqual(authReasons(spans, "Auth.participant"), ["missing", "malformed", "invalid", "expired"])
    })
  )

  it.effect("the Embed Key gate records missing, malformed, unknown, revoked and expired keys", () =>
    Effect.gen(function* () {
      const spans: Array<Tracer.NativeSpan> = []
      const { fetchRaw, makeEmbedClient, makeFacilitatorClient } = yield* TestApp.makeAppWith({ spans })
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Ready?", ["Yes", "No"])
      const revoked = yield* facilitator.createEmbedKey()
      yield* facilitator.revokeEmbedKey({ params: { embedKeyId: revoked.embedKey.id } })
      const expiring = yield* facilitator.createEmbedKey()
      const activate = `/api/embed/polls/${poll.id}/activate`

      yield* fetchRaw(activate, { method: "POST" })
      yield* fetchRaw(activate, { method: "POST", headers: { authorization: "Basic abc" } })
      yield* (yield* makeEmbedClient("ek_not-a-real-key")).embed
        .activatePoll({ params: { pollId: poll.id } })
        .pipe(Effect.flip)
      yield* (yield* makeEmbedClient(revoked.secret)).embed
        .activatePoll({ params: { pollId: poll.id } })
        .pipe(Effect.flip)
      yield* TestClock.adjust(Duration.hours(24))
      yield* (yield* makeEmbedClient(expiring.secret)).embed
        .activatePoll({ params: { pollId: poll.id } })
        .pipe(Effect.flip)

      assert.deepStrictEqual(authReasons(spans, "Auth.embedKey"), [
        "missing",
        "malformed",
        "unknown",
        "revoked",
        "expired"
      ])
      const [, , , revokedSpan] = named(spans, "Auth.embedKey")
      assert.isFalse([...revokedSpan!.attributes.values()].includes(revoked.secret))
    })
  )

  it.effect("the Facilitator gate tells an expired Access token from a forged one", () =>
    Effect.gen(function* () {
      const team = yield* TestAccess.makeTeam
      const spans: Array<Tracer.NativeSpan> = []
      const { makeAccessClient, makeClient } = yield* TestApp.makeAppWith({ identity: team.identity, spans })
      const expired = yield* team.signToken({ email: "ada@example.com", expiresInSeconds: -60 })
      const forged = yield* team.signToken({ email: "ada@example.com", signedByStranger: true })

      yield* (yield* makeClient).facilitator.listPresentations().pipe(Effect.flip)
      yield* (yield* makeAccessClient(expired)).facilitator.listPresentations().pipe(Effect.flip)
      yield* (yield* makeAccessClient(forged)).facilitator.listPresentations().pipe(Effect.flip)
      yield* (yield* makeAccessClient("not.a.jwt")).facilitator.listPresentations().pipe(Effect.flip)

      assert.deepStrictEqual(authReasons(spans, "Auth.facilitator"), ["missing", "expired", "invalid", "malformed"])
    })
  )

  it.effect(
    "a flush is its own trace, linked to every change in its batch, and its messages carry its traceparent",
    () =>
      Effect.gen(function* () {
        const spans: Array<Tracer.NativeSpan> = []
        const { makeClient, makeFacilitatorClient, openSocket } = yield* TestApp.makeAppWith({ spans })
        const facilitatorClient = yield* makeFacilitatorClient()
        const { facilitator } = facilitatorClient
        const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", ["Tabs", "Spaces"])
        yield* facilitator.activatePoll({ params: { pollId: poll.id } })
        yield* settle
        const ada = yield* TestApp.makeParticipant(makeClient)
        const grace = yield* TestApp.makeParticipant(makeClient)
        const presenter = yield* openSocket(facilitatorClient, `/api/live/presentations/${poll.presentationId}`)
        const adaSocket = yield* openSocket(ada, "/api/live/participant")

        yield* ada.participant.respond({ params: { pollId: poll.id }, payload: { optionId: poll.options[0]!.id } })
        yield* grace.participant.respond({ params: { pollId: poll.id }, payload: { optionId: poll.options[1]!.id } })
        yield* settle

        const flush = named(spans, "LiveUpdates.flush").at(-1)!
        const responds = named(spans, "WorkshopRoom.respond")
        assert.isTrue(Option.isNone(flush.parent))
        assert.deepStrictEqual(
          flush.links.map((link) => link.span.spanId),
          responds.map((span) => span.spanId)
        )
        assert.strictEqual(flush.attributes.get(Attr.liveBatchChanges), 2)
        assert.strictEqual(flush.attributes.get(Attr.liveBatchRecipientsPresentation), 1)
        assert.strictEqual(flush.attributes.get(Attr.liveBatchRecipientsParticipant), 1)
        assert.strictEqual(flush.attributes.get(Attr.liveBatchMessages), 2)
        assert.strictEqual(flush.attributes.get(Attr.liveBatchSendFailures), 0)

        const traceparent = `00-${flush.traceId}-${flush.spanId}-01`
        const [presenterFirst, presenterUpdate] = yield* presenter.messages
        const [, adaUpdate] = yield* adaSocket.messages
        assert.strictEqual(presenterUpdate?.traceparent, traceparent)
        assert.strictEqual(adaUpdate?.traceparent, traceparent)
        const accept = named(spans, "LiveSockets.accept")[0]!
        assert.strictEqual(presenterFirst?.traceparent, `00-${accept.traceId}-${accept.spanId}-01`)
        assert.deepStrictEqual(
          accept.events.map(([name]) => name),
          ["first_snapshot.sent"]
        )
        assert.isTrue(named(spans, "LiveUpdates.connect.presentation").length === 1)
      })
  )

  it.effect("live messages carry no traceparent when nothing is tracing", () =>
    Effect.gen(function* () {
      const { makeClient, makeFacilitatorClient, openSocket } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", ["Tabs", "Spaces"])
      const socket = yield* openSocket(yield* makeClient, `/api/live/polls/${poll.id}`)

      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* settle

      const messages = yield* socket.messages
      assert.strictEqual(messages.length, 2)
      assert.isTrue(messages.every((message) => message.traceparent === undefined))
    })
  )

  it.effect("a snapshot that fails is logged and skipped, and the rest of the batch still goes out", () =>
    Effect.gen(function* () {
      let failing = false
      const spans: Array<Tracer.NativeSpan> = []
      const { makeClient, makeFacilitatorClient, openSocket } = yield* TestApp.makeAppWith({
        spans,
        room: (room) => ({
          ...room,
          getResults: (pollId) => (failing ? Effect.die(new Error("results broke")) : room.getResults(pollId))
        })
      })
      const facilitatorClient = yield* makeFacilitatorClient()
      const { facilitator } = facilitatorClient
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", ["Tabs", "Spaces"])
      const ada = yield* TestApp.makeParticipant(makeClient)
      const results = yield* openSocket(yield* makeClient, `/api/live/polls/${poll.id}`)
      const presenter = yield* openSocket(facilitatorClient, `/api/live/presentations/${poll.presentationId}`)
      const adaSocket = yield* openSocket(ada, "/api/live/participant")

      failing = true
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* settle

      assert.strictEqual((yield* results.messages).length, 1)
      assert.strictEqual((yield* presenter.messages).length, 2)
      assert.strictEqual((yield* adaSocket.messages).length, 2)
      const flush = named(spans, "LiveUpdates.flush").at(-1)!
      assert.strictEqual(flush.attributes.get(Attr.liveBatchSnapshotFailures), 1)
      assert.strictEqual(flush.attributes.get(Attr.liveBatchAllParticipants), true)
    })
  )

  it.effect("migrations are named spans with a migrated event each", () =>
    Effect.gen(function* () {
      const spans: Array<Tracer.NativeSpan> = []
      yield* TestApp.makeAppWith({ spans })

      const [room] = named(spans, "WorkshopRoom.migrate")
      const [embedKeys] = named(spans, "EmbedKeys.migrate")
      assert.strictEqual(room!.attributes.get(Attr.migrationsApplied), 5)
      assert.strictEqual(room!.events.filter(([name]) => name === "migrated").length, 5)
      assert.strictEqual(embedKeys!.attributes.get(Attr.migrationsApplied), 1)
    })
  )
})

/** Lets the broadcaster see the change, then runs one batch window. */
const settle = Effect.gen(function* () {
  yield* Effect.yieldNow
  yield* TestClock.adjust(BATCH_WINDOW)
})

const named = (spans: ReadonlyArray<Tracer.NativeSpan>, name: string) => spans.filter((span) => span.name === name)

/** Each `gate` span's reason, or `ok`, oldest first. */
const authReasons = (spans: ReadonlyArray<Tracer.NativeSpan>, name: string) =>
  named(spans, name).map((span) =>
    span.attributes.get(Attr.authResult) === "ok" ? "ok" : String(span.attributes.get(Attr.authReason))
  )

const requestTo = (url: string, headers?: Record<string, string>) =>
  HttpServerRequest.fromWeb(new Request(new URL(url, "http://localhost"), { headers: headers ?? {} }))
