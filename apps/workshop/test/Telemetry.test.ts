import { assert, describe, it } from "@effect/vitest"
import {
  Duration,
  Effect,
  Layer,
  Option,
  Redacted,
  Schema,
  type Tracer
} from "effect"
import { Mac, SecureRandom } from "effect/crypto"
import { Base64Url } from "effect/encoding"
import { HttpServerRequest } from "effect/http"
import { Jwk, Jwt } from "effect/jose"
import { TestClock } from "effect/testing"
import {
  isOtlpProxyRequest,
  serverSpanName
} from "../src/server/HttpTracing.ts"
import { PARTICIPANT_COOKIE } from "../src/server/ParticipantIdentity.ts"
import { Attr } from "../src/server/Telemetry.ts"
import * as TestAccess from "./TestAccess.ts"
import * as TestApp from "./TestApp.ts"

describe("Telemetry", () => {
  it.effect("server spans carry the route template, never raw ids", () =>
    Effect.gen(function*() {
      const spans: Array<Tracer.NativeSpan> = []
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeAppWith({
        spans
      })
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })

      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: poll.options[0]!.id }
      })

      const servers = spans.filter((span) => span.kind === "server")
      const routes = servers.map(routeOf)
      assert.include(routes, "/api/participant/polls/:pollId/response")
      assert.include(routes, "/api/facilitator/polls/:pollId/activate")
      assert.include(
        servers.map((span) => span.name),
        "PUT /api/participant/polls/:pollId/response"
      )
      assert.isFalse(
        servers.some((span) => span.name.includes(String(poll.id)))
      )
    }))

  it("names a server span by its method and route template", () => {
    assert.strictEqual(
      serverSpanName(requestTo("/api/live/polls/12?x=1")),
      "GET /api/live/polls/:pollId"
    )
    assert.strictEqual(serverSpanName(requestTo("/api/nope")), "GET")
    assert.strictEqual(
      serverSpanName(
        HttpServerRequest.fromWeb(
          new Request("http://localhost/api/deck/polls/3/activate", {
            method: "OPTIONS"
          })
        )
      ),
      "OPTIONS /api/deck/polls/:pollId/activate"
    )
  })

  it("spots relay posts", () => {
    assert.isTrue(isOtlpProxyRequest(requestTo("/api/otlp/v1/traces")))
    assert.isFalse(isOtlpProxyRequest(requestTo("/api/otlpx")))
  })

  it.effect("a live stream continues the trace in its request's traceparent header", () =>
    Effect.gen(function*() {
      const spans: Array<Tracer.NativeSpan> = []
      const { fetchRaw, makeFacilitatorClient } = yield* TestApp.makeAppWith({
        spans
      })
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      const traceId = "0af7651916cd43dd8448eb211c80319c"

      const response = yield* fetchRaw(`/api/live/polls/${poll.id}`, {
        headers: { traceparent: `00-${traceId}-b7ad6b7169203331-01` }
      })
      yield* Effect.promise(() => response.body!.cancel())

      const server = spans.find((span) =>
        routeOf(span) === "/api/live/polls/:pollId"
      )!
      const subscribe = named(spans, "LiveUpdates.subscribe")[0]!
      assert.strictEqual(response.status, 200)
      assert.strictEqual(server.traceId, traceId)
      assert.strictEqual(subscribe.traceId, traceId)
      assert.strictEqual(subscribe.attributes.get(Attr.liveRole), "poll")
    }))

  it.effect("Room spans carry the actor and ids, and refused operations fail their span", () =>
    Effect.gen(function*() {
      const spans: Array<Tracer.NativeSpan> = []
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeAppWith({
        spans
      })
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      yield* ada.participant
        .respond({
          params: { pollId: poll.id },
          payload: { optionId: poll.options[0]!.id }
        })
        .pipe(Effect.flip)
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })

      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: poll.options[0]!.id }
      })
      yield* ada.participant.respond({
        params: { pollId: poll.id },
        payload: { optionId: poll.options[1]!.id }
      })

      const [refused, first, second] = named(spans, "WorkshopRoom.respond")
      assert.strictEqual(
        refused!.status._tag === "Ended" && refused!.status.exit._tag,
        "Failure"
      )
      for (const span of [first!, second!]) {
        assert.strictEqual(span.attributes.get(Attr.actor), "participant")
        assert.isString(span.attributes.get(Attr.participantId))
        const transaction = childrenOf(spans, span).find((child) =>
          child.name === "sql.transaction"
        )!
        assert.strictEqual(transaction.attributes.get(Attr.pollId), poll.id)
        assert.strictEqual(
          transaction.attributes.get(Attr.pollKind),
          "multipleChoice"
        )
      }
      assert.strictEqual(first!.attributes.get(Attr.responseReplaced), false)
      assert.strictEqual(second!.attributes.get(Attr.responseReplaced), true)

      const [activate] = named(spans, "WorkshopRoom.activatePoll")
      assert.strictEqual(activate!.attributes.get(Attr.actor), "facilitator")
      assert.match(
        String(activate!.attributes.get(Attr.facilitatorId)),
        /^[0-9a-f]{12}$/
      )
      assert.strictEqual(activate!.attributes.get(Attr.pollStatusFrom), "draft")
      assert.strictEqual(activate!.attributes.get(Attr.pollStatusTo), "active")
      assert.isFalse(
        spans.some((span) =>
          [...span.attributes.values()].some((value) =>
            value === TestApp.FACILITATOR_EMAIL
          )
        )
      )
    }))

  it.effect("the Participant gate records why a cookie was refused", () =>
    Effect.gen(function*() {
      const spans: Array<Tracer.NativeSpan> = []
      const { fetchRaw, makeClient, makeFacilitatorClient } = yield* TestApp
        .makeAppWith({ spans })
      const { facilitator } = yield* makeFacilitatorClient()
      const ada = yield* TestApp.makeParticipant(makeClient)
      const grace = yield* TestApp.makeParticipant(makeClient)

      yield* fetchRaw("/api/participant/snapshot")
      yield* fetchRaw("/api/participant/snapshot", {
        headers: { cookie: `${PARTICIPANT_COOKIE}=not-a-cookie` }
      })
      yield* fetchRaw("/api/participant/snapshot", {
        headers: { cookie: `${PARTICIPANT_COOKIE}=${yield* forgedCookie}` }
      })
      yield* facilitator.changeJoinCode({ payload: { joinCode: "new-code" } })
      const signedOut = yield* grace.participant.getSnapshot().pipe(Effect.flip)
      yield* TestClock.adjust(Duration.hours(25))
      const expired = yield* ada.participant.getSnapshot().pipe(Effect.flip)

      assert.strictEqual(signedOut._tag, "Unauthorized")
      assert.strictEqual(expired._tag, "Unauthorized")
      // Joining reads an existing cookie without the gate, so the first span is
      // the missing cookie. A cookie for an earlier Join Code passes the gate
      // (`ok`); the room service refuses it after, on the request's span.
      assert.deepStrictEqual(authReasons(spans, "Auth.participant"), [
        "missing",
        "malformed",
        "invalid",
        "ok",
        "expired"
      ])
      assert.isTrue(
        spans.some((span) =>
          span.attributes.get(Attr.authReason) === "joinCodeChanged"
        )
      )
    }))

  it.effect("the Presenter Token gate records missing, malformed, unknown, revoked and expired keys", () =>
    Effect.gen(function*() {
      const spans: Array<Tracer.NativeSpan> = []
      const { fetchRaw, makeDeckClient, makeFacilitatorClient } = yield* TestApp
        .makeAppWith({ spans })
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Ready?", ["Yes", "No"])
      const revoked = yield* facilitator.createPresenterToken()
      yield* facilitator.revokePresenterToken({
        params: { presenterTokenId: revoked.presenterToken.id }
      })
      const expiring = yield* facilitator.createPresenterToken()
      const activate = `/api/deck/polls/${poll.id}/activate`

      yield* fetchRaw(activate, { method: "POST" })
      yield* fetchRaw(activate, {
        method: "POST",
        headers: { authorization: "Basic abc" }
      })
      yield* (yield* makeDeckClient("pt_not-a-real-key")).deck
        .activatePoll({ params: { pollId: poll.id } })
        .pipe(Effect.flip)
      yield* (yield* makeDeckClient(revoked.secret)).deck
        .activatePoll({ params: { pollId: poll.id } })
        .pipe(Effect.flip)
      yield* TestClock.adjust(Duration.hours(24))
      yield* (yield* makeDeckClient(expiring.secret)).deck
        .activatePoll({ params: { pollId: poll.id } })
        .pipe(Effect.flip)

      assert.deepStrictEqual(authReasons(spans, "Auth.presenterToken"), [
        "missing",
        "malformed",
        "unknown",
        "revoked",
        "expired"
      ])
      const [, , , revokedSpan] = named(spans, "Auth.presenterToken")
      assert.isFalse(
        [...revokedSpan!.attributes.values()].includes(revoked.secret)
      )
    }))

  it.effect("the Facilitator gate tells an expired Access token from a forged one", () =>
    Effect.gen(function*() {
      const team = yield* TestAccess.makeTeam
      const spans: Array<Tracer.NativeSpan> = []
      const { makeAccessClient, makeClient } = yield* TestApp.makeAppWith({
        identity: team.identity,
        spans
      })
      const expired = yield* team.signToken({
        email: "ada@example.com",
        expiresInSeconds: -60
      })
      const forged = yield* team.signToken({
        email: "ada@example.com",
        signedByStranger: true
      })

      yield* (yield* makeClient).facilitator.listPresentations().pipe(
        Effect.flip
      )
      yield* (yield* makeAccessClient(expired)).facilitator.listPresentations()
        .pipe(Effect.flip)
      yield* (yield* makeAccessClient(forged)).facilitator.listPresentations()
        .pipe(Effect.flip)
      yield* (yield* makeAccessClient("not.a.jwt")).facilitator
        .listPresentations().pipe(Effect.flip)

      assert.deepStrictEqual(authReasons(spans, "Auth.facilitator"), [
        "missing",
        "expired",
        "invalid",
        "malformed"
      ])
    }))

  it.effect(
    "a flush is its own trace, linked to every change in its batch, and its messages carry its traceparent",
    () =>
      Effect.gen(function*() {
        const spans: Array<Tracer.NativeSpan> = []
        const { makeClient, makeFacilitatorClient } = yield* TestApp
          .makeAppWith({ spans })
        const facilitatorClient = yield* makeFacilitatorClient()
        const { facilitator } = facilitatorClient
        const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
          "Tabs",
          "Spaces"
        ])
        yield* facilitator.activatePoll({ params: { pollId: poll.id } })
        yield* TestApp.settle
        const ada = yield* TestApp.makeParticipant(makeClient)
        const grace = yield* TestApp.makeParticipant(makeClient)
        const presenter = yield* TestApp.follow(
          facilitatorClient.live.presentation({
            params: { presentationId: poll.presentationId }
          })
        )
        const adaStream = yield* TestApp.follow(ada.live.participant())

        yield* ada.participant.respond({
          params: { pollId: poll.id },
          payload: { optionId: poll.options[0]!.id }
        })
        yield* grace.participant.respond({
          params: { pollId: poll.id },
          payload: { optionId: poll.options[1]!.id }
        })
        yield* TestApp.settle

        const flush = named(spans, "LiveUpdates.flush").at(-1)!
        const responds = named(spans, "WorkshopRoom.respond")
        assert.isTrue(Option.isNone(flush.parent))
        assert.deepStrictEqual(
          flush.links.map((link) => link.span.spanId),
          responds.map((span) => span.spanId)
        )
        assert.strictEqual(flush.attributes.get(Attr.liveBatchChanges), 2)
        assert.strictEqual(
          flush.attributes.get(Attr.liveBatchRecipientsPresentation),
          1
        )
        assert.strictEqual(
          flush.attributes.get(Attr.liveBatchRecipientsParticipant),
          1
        )
        assert.strictEqual(flush.attributes.get(Attr.liveBatchMessages), 2)
        assert.strictEqual(flush.attributes.get(Attr.liveBatchSendFailures), 0)

        const traceparent = `00-${flush.traceId}-${flush.spanId}-01`
        const [presenterFirst, presenterUpdate] = yield* presenter.messages
        const [, adaUpdate] = yield* adaStream.messages
        assert.strictEqual(presenterUpdate?.traceparent, traceparent)
        assert.strictEqual(adaUpdate?.traceparent, traceparent)
        const subscribe = named(spans, "LiveUpdates.subscribe")[0]!
        assert.strictEqual(
          subscribe.attributes.get(Attr.liveRole),
          "presentation"
        )
        assert.strictEqual(
          presenterFirst?.traceparent,
          `00-${subscribe.traceId}-${subscribe.spanId}-01`
        )
      })
  )

  it.effect("live messages carry no traceparent when nothing is tracing", () =>
    Effect.gen(function*() {
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeApp
      const { facilitator } = yield* makeFacilitatorClient()
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      const stream = yield* TestApp.follow(
        (yield* makeClient).live.poll({ params: { pollId: poll.id } })
      )

      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* TestApp.settle

      const messages = yield* stream.messages
      assert.strictEqual(messages.length, 2)
      assert.isTrue(
        messages.every((message) => message.traceparent === undefined)
      )
    }))

  it.effect("a snapshot that fails is logged and skipped, and the rest of the batch still goes out", () =>
    Effect.gen(function*() {
      let failing = false
      const spans: Array<Tracer.NativeSpan> = []
      const { makeClient, makeFacilitatorClient } = yield* TestApp.makeAppWith({
        spans,
        room: (room) => ({
          ...room,
          getResults: (
            pollId
          ) => (failing
            ? Effect.die(new Error("results broke"))
            : room.getResults(pollId))
        })
      })
      const facilitatorClient = yield* makeFacilitatorClient()
      const { facilitator } = facilitatorClient
      const poll = yield* TestApp.addPoll(facilitator, "Tabs or spaces?", [
        "Tabs",
        "Spaces"
      ])
      const ada = yield* TestApp.makeParticipant(makeClient)
      const results = yield* TestApp.follow(
        (yield* makeClient).live.poll({ params: { pollId: poll.id } })
      )
      const presenter = yield* TestApp.follow(
        facilitatorClient.live.presentation({
          params: { presentationId: poll.presentationId }
        })
      )
      const adaStream = yield* TestApp.follow(ada.live.participant())

      failing = true
      yield* facilitator.activatePoll({ params: { pollId: poll.id } })
      yield* TestApp.settle

      assert.strictEqual((yield* results.messages).length, 1)
      assert.strictEqual((yield* presenter.messages).length, 2)
      assert.strictEqual((yield* adaStream.messages).length, 2)
      const flush = named(spans, "LiveUpdates.flush").at(-1)!
      assert.strictEqual(
        flush.attributes.get(Attr.liveBatchSnapshotFailures),
        1
      )
      assert.strictEqual(
        flush.attributes.get(Attr.liveBatchAllParticipants),
        true
      )
    }))
})

const named = (spans: ReadonlyArray<Tracer.NativeSpan>, name: string) =>
  spans.filter((span) => span.name === name)

const routeOf = (span: Tracer.NativeSpan) => span.attributes.get("http.route")

const childrenOf = (
  spans: ReadonlyArray<Tracer.NativeSpan>,
  parent: Tracer.NativeSpan
) =>
  spans.filter((span) =>
    Option.isSome(span.parent) && span.parent.value.spanId === parent.spanId
  )

const authReasons = (spans: ReadonlyArray<Tracer.NativeSpan>, name: string) =>
  named(spans, name).map((span) =>
    span.attributes.get(Attr.authResult) === "ok"
      ? "ok"
      : String(span.attributes.get(Attr.authReason))
  )

/** A well-formed Participant cookie signed with someone else's key. */
const forgedCookie = Effect.gen(function*() {
  const key = yield* Jwk.importSecret(
    Redacted.make(
      {
        kty: "oct",
        k: Base64Url.encode(new Uint8Array(32).fill(7))
      } as const
    ),
    "HS256"
  )
  const token = yield* Jwt.sign(
    Schema.Struct({
      sub: Schema.String,
      exp: Schema.Int,
      joinCodeVersion: Schema.Int
    }),
    { sub: "someone", exp: 9_999_999_999, joinCodeVersion: 1 },
    key
  )
  return Redacted.value(token)
}).pipe(
  Effect.provide(
    Mac.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto))
  ),
  Effect.orDie
)

const requestTo = (url: string, headers?: Record<string, string>) =>
  HttpServerRequest.fromWeb(
    new Request(new URL(url, "http://localhost"), { headers: headers ?? {} })
  )
