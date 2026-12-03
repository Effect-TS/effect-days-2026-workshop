/**
 * The server side of the HTTP API. It needs the Workshop room service, Embed
 * Keys, live streams, a Facilitator identity and a Participant identity. The
 * Worker provides the first three from `WorkshopObject` over RPC; the tests
 * provide them in-process on Node SQLite.
 *
 * A Participant whose cookie is for an earlier Join Code (`JoinCodeChanged`,
 * found by the room service) is answered `Unauthorized`, like an expired
 * cookie, so the browser treats both the same way.
 */
import {
  Api,
  CurrentFacilitator,
  CurrentParticipant,
  EMBED_API_PREFIX,
  EmbedKeyAuthorization,
  type Facilitator,
  FacilitatorAuthorization,
  LIVE_POLLS_PREFIX,
  ParticipantAuthorization
} from "@workshop/domain"
import { Effect, Layer, Option, Result } from "effect"
import { Digest } from "effect/crypto"
import { HttpMiddleware, HttpRouter, HttpServerRequest } from "effect/http"
import { HttpApiBuilder, HttpApiError } from "effect/http-api"
import * as Auth from "./Auth.ts"
import { EmbedKeys } from "./EmbedKeys.ts"
import { FacilitatorIdentity } from "./FacilitatorIdentity.ts"
import { LiveStreams } from "./LiveStreams.ts"
import { ParticipantIdentity } from "./ParticipantIdentity.ts"
import * as Telemetry from "./Telemetry.ts"
import { WorkshopRoom } from "./WorkshopRoom.ts"

const FacilitatorApiLayer = HttpApiBuilder.group(
  Api,
  "facilitator",
  Effect.fnUntraced(function*(handlers) {
    const room = yield* WorkshopRoom
    const embedKeys = yield* EmbedKeys

    return handlers.handleAll({
      listPresentations: () => room.listPresentations,
      createPresentation: ({ payload }) => room.createPresentation(payload),
      renamePresentation: ({ params, payload }) =>
        room.renamePresentation({
          presentationId: params.presentationId,
          title: payload.title
        }),
      deletePresentation: ({ params }) =>
        room.deletePresentation(params.presentationId),
      getPresenter: ({ params }) =>
        room.getPresenterSnapshot(params.presentationId),
      changeJoinCode: ({ payload }) => room.changeJoinCode(payload.joinCode),
      addMultipleChoicePoll: ({ params, payload }) =>
        room.addMultipleChoicePoll({
          presentationId: params.presentationId,
          ...payload
        }),
      addWordCloudPoll: ({ params, payload }) =>
        room.addWordCloudPoll({
          presentationId: params.presentationId,
          question: payload.question
        }),
      reorderPolls: ({ params, payload }) =>
        room.reorderPolls({
          presentationId: params.presentationId,
          pollIds: payload.pollIds
        }),
      editPoll: ({ params, payload }) =>
        room.editPoll({ pollId: params.pollId, ...payload }),
      deletePoll: ({ params }) => room.deletePoll(params.pollId),
      activatePoll: ({ params }) => room.activatePoll(params.pollId),
      closePoll: ({ params }) => room.closePoll(params.pollId),
      clearResponses: ({ params }) => room.clearResponses(params.pollId),
      hideEntry: ({ params, payload }) =>
        room.hideEntry({ pollId: params.pollId, text: payload.text }),
      setHiddenResults: ({ params, payload }) =>
        room.setHiddenResults({
          pollId: params.pollId,
          hiddenResults: payload.hiddenResults
        }),
      revealResults: ({ params }) => room.revealResults(params.pollId),
      listParticipants: () => room.listParticipants,
      removeParticipant: ({ params }) =>
        room.removeParticipant(params.participantId),
      listEmbedKeys: () => embedKeys.list,
      createEmbedKey: () => embedKeys.create,
      revokeEmbedKey: ({ params }) => embedKeys.revoke(params.embedKeyId)
    })
  })
)

const ParticipantApiLayer = HttpApiBuilder.group(
  Api,
  "participant",
  Effect.fnUntraced(function*(handlers) {
    const room = yield* WorkshopRoom
    const identity = yield* ParticipantIdentity

    return handlers.handleAll({
      join: ({ payload }) => Effect.asVoid(identity.join(payload.joinCode)),
      getSnapshot: () =>
        Effect.flatMap(CurrentParticipant, room.getParticipantSnapshot).pipe(
          Effect.catchTag("JoinCodeChanged", signedOut)
        ),
      respond: ({ params, payload }) =>
        Effect.flatMap(
          CurrentParticipant,
          (participant) =>
            room.respond({
              participant,
              pollId: params.pollId,
              response: payload
            })
        ).pipe(Effect.catchTag("JoinCodeChanged", signedOut))
    })
  })
)

const ResultsApiLayer = HttpApiBuilder.group(
  Api,
  "results",
  Effect.fnUntraced(function*(handlers) {
    const room = yield* WorkshopRoom

    return handlers.handleAll({
      getResults: ({ params }) => room.getResults(params.pollId)
    })
  })
)

const EmbedApiLayer = HttpApiBuilder.group(
  Api,
  "embed",
  Effect.fnUntraced(function*(handlers) {
    const room = yield* WorkshopRoom

    return handlers.handleAll({
      getJoinInfo: () =>
        Effect.map(room.getJoinCode, (joinCode) => ({ joinCode })),
      listPresentations: () => room.listPresentations,
      activatePoll: ({ params }) => room.activatePoll(params.pollId),
      closePoll: ({ params }) => room.closePoll(params.pollId)
    })
  })
)

/** Each live endpoint's stream; auth and not-found fail before any stream starts. */
const LiveApiLayer = HttpApiBuilder.group(
  Api,
  "live",
  Effect.fnUntraced(function*(handlers) {
    const live = yield* LiveStreams

    return handlers.handleAll({
      participant: () =>
        Effect.flatMap(CurrentParticipant, live.participant).pipe(
          Effect.catchTag("JoinCodeChanged", signedOut)
        ),
      poll: ({ params }) => live.poll(params.pollId),
      presentation: ({ params }) => live.presentation(params.presentationId)
    })
  })
)

/** Embed control carries the Embed Key as `Authorization: Bearer <secret>`. */
const EmbedKeyAuthorizationLayer = Layer.effect(
  EmbedKeyAuthorization,
  Effect.gen(function*() {
    const embedKeys = yield* EmbedKeys
    const verify = (request: HttpServerRequest.HttpServerRequest) => {
      const authorization = request.headers.authorization
      if (authorization === undefined || authorization.length === 0) {
        return Effect.succeed(Result.fail<Auth.AuthReason>("missing"))
      }

      const match = /^Bearer\s+(\S+)$/i.exec(authorization)

      return match === null
        ? Effect.succeed(Result.fail<Auth.AuthReason>("malformed"))
        : embedKeys.verify(match[1]!)
    }

    return EmbedKeyAuthorization.of((httpEffect) =>
      Effect.flatMap(
        authorize("embedKey", verify, (embedKeyId) =>
          Effect.succeed({ [Telemetry.Attr.embedKeyId]: embedKeyId })),
        ({ asActor }) =>
          asActor(httpEffect)
      )
    )
  })
)

const ParticipantAuthorizationLayer = Layer.effect(
  ParticipantAuthorization,
  Effect.map(
    ParticipantIdentity,
    (identity) =>
      ParticipantAuthorization.of((httpEffect) =>
        Effect.flatMap(
          authorize("participant", identity.identify, (participant) =>
            Effect.succeed({
              [Telemetry.Attr.participantId]: participant.id,
              [Telemetry.Attr.joinCodeVersion]: participant.joinCodeVersion
            })),
          ({ identity, asActor }) =>
            asActor(
              Effect.provideService(httpEffect, CurrentParticipant, identity)
            )
        )
      )
  )
)

const FacilitatorAuthorizationLayer = Layer.effect(
  FacilitatorAuthorization,
  Effect.gen(function*() {
    const identity = yield* FacilitatorIdentity
    const digest = yield* Digest.Digest
    const attributes = (facilitator: Facilitator) =>
      Effect.map(
        Auth.facilitatorId(facilitator.email).pipe(
          Effect.provideService(Digest.Digest, digest)
        ),
        (id) => ({
          [Telemetry.Attr.facilitatorId]: id
        })
      )

    return FacilitatorAuthorization.of((httpEffect) =>
      Effect.flatMap(
        authorize("facilitator", identity.identify, attributes),
        ({ identity, asActor }) =>
          asActor(
            Effect.provideService(httpEffect, CurrentFacilitator, identity)
          )
      )
    )
  })
)

/**
 * CORS for what a Slidev deck on another origin calls: Embed control, with
 * the Embed Key as a bearer token, and a Poll's public live results stream.
 * No cookie is involved in either, so any origin may. Every other endpoint
 * keeps the browser's same-origin default.
 */
const DeckCorsLayer = HttpRouter.middleware(
  (httpEffect) => {
    const withEmbedCors = embedCors(httpEffect)
    const withLiveCors = liveCors(httpEffect)
    return Effect.flatMap(
      HttpServerRequest.HttpServerRequest,
      (request) =>
        request.url.startsWith(`${EMBED_API_PREFIX}/`)
          ? withEmbedCors
          : request.url.startsWith(`${LIVE_POLLS_PREFIX}/`)
          ? withLiveCors
          : httpEffect
    )
  },
  { global: true }
)

const embedCors = HttpMiddleware.cors({
  allowedMethods: ["GET", "POST"],
  allowedHeaders: ["authorization"],
  maxAge: 600
})

const liveCors = HttpMiddleware.cors({
  allowedMethods: ["GET"],
  maxAge: 600
})

/** Every HttpApi group's handlers and middleware. */
export const ApiLayer = Layer.mergeAll(HttpApiBuilder.layer(Api), DeckCorsLayer)
  .pipe(
    Layer.provide([
      FacilitatorApiLayer,
      ParticipantApiLayer,
      ResultsApiLayer,
      EmbedApiLayer,
      LiveApiLayer
    ]),
    Layer.provide([
      FacilitatorAuthorizationLayer,
      ParticipantAuthorizationLayer,
      EmbedKeyAuthorizationLayer
    ]),
    Layer.provide(Digest.layerWebCrypto)
  )

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/**
 * Checks the request at `gate` (an `Auth.<gate>` span, see
 * `Auth.authenticate`): whoever `identify` finds, and a wrapper that
 * runs the handler as that actor, or fails with `Unauthorized`.
 */
const authorize = Effect.fnUntraced(function*<S, IE>(
  gate: Auth.AuthGate,
  identify: (
    request: HttpServerRequest.HttpServerRequest
  ) => Effect.Effect<Result.Result<S, Auth.AuthReason>, IE>,
  identityAttributes: (identity: S) => Effect.Effect<Record<string, unknown>>
) {
  const request = yield* HttpServerRequest.HttpServerRequest
  const maybeIdentity = yield* Auth.authenticate(gate, identify(request))
  if (Option.isNone(maybeIdentity)) {
    return yield* new HttpApiError.Unauthorized()
  }

  const identity = maybeIdentity.value
  const attributes = yield* identityAttributes(identity)

  return { identity, asActor: Telemetry.asActor(actorOf[gate], attributes) }
})

/**
 * Answers a Participant cookie for an earlier Join Code as `Unauthorized`, the
 * same as an expired one, recorded as a rejection by the Participant gate.
 */
const signedOut = () =>
  Effect.andThen(
    Auth.rejected("participant", "joinCodeChanged"),
    Effect.fail(new HttpApiError.Unauthorized())
  )

const actorOf: Record<Auth.AuthGate, Telemetry.Actor> = {
  participant: "participant",
  facilitator: "facilitator",
  embedKey: "embed"
}
