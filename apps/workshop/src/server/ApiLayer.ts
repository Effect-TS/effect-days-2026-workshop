/**
 * The server side of the HTTP API. It needs the Workshop room service, a
 * Facilitator identity, a Participant identity and the Workshop config (the
 * Presenter View shows the Join Code), so the same Layer runs in the Durable
 * Object and in the tests.
 */
import {
  Api,
  CurrentFacilitator,
  CurrentParticipant,
  FacilitatorAuthorization,
  ParticipantAuthorization,
  PresenterView
} from "@workshop/domain"
import { Effect, Layer, Option, Redacted } from "effect"
import { HttpServerRequest } from "effect/http"
import { HttpApiBuilder, HttpApiError } from "effect/http-api"
import { FacilitatorIdentity } from "./FacilitatorIdentity.ts"
import { ParticipantIdentity } from "./ParticipantIdentity.ts"
import { WorkshopConfig } from "./WorkshopConfig.ts"
import { WorkshopRoom } from "./WorkshopRoom.ts"

const FacilitatorApiLayer = HttpApiBuilder.group(
  Api,
  "facilitator",
  Effect.fn(function* (handlers) {
    const room = yield* WorkshopRoom
    const config = yield* WorkshopConfig

    return handlers.handleAll({
      listPresentations: () => room.listPresentations,
      createPresentation: ({ payload }) => room.createPresentation(payload),
      renamePresentation: ({ params, payload }) =>
        room.renamePresentation({ presentationId: params.presentationId, title: payload.title }),
      deletePresentation: ({ params }) => room.deletePresentation(params.presentationId),
      getPresenter: ({ params }) =>
        Effect.map(room.getPresenterSnapshot(params.presentationId), (snapshot) =>
          PresenterView.make({ joinCode: Redacted.value(config.joinCode), snapshot })
        ),
      addMultipleChoicePoll: ({ params, payload }) =>
        room.addMultipleChoicePoll({ presentationId: params.presentationId, ...payload }),
      addWordCloudPoll: ({ params, payload }) =>
        room.addWordCloudPoll({ presentationId: params.presentationId, question: payload.question }),
      reorderPolls: ({ params, payload }) =>
        room.reorderPolls({ presentationId: params.presentationId, pollIds: payload.pollIds }),
      editPoll: ({ params, payload }) => room.editPoll({ pollId: params.pollId, ...payload }),
      deletePoll: ({ params }) => room.deletePoll(params.pollId),
      activatePoll: ({ params }) => room.activatePoll(params.pollId),
      closePoll: ({ params }) => room.closePoll(params.pollId),
      clearResponses: ({ params }) => room.clearResponses(params.pollId),
      hideEntry: ({ params, payload }) => room.hideEntry({ pollId: params.pollId, text: payload.text })
    })
  })
)

const ParticipantApiLayer = HttpApiBuilder.group(
  Api,
  "participant",
  Effect.fn(function* (handlers) {
    const room = yield* WorkshopRoom
    const identity = yield* ParticipantIdentity

    return handlers.handleAll({
      join: ({ payload }) => Effect.asVoid(identity.join(payload.joinCode)),
      getSnapshot: () => Effect.flatMap(CurrentParticipant, room.getParticipantSnapshot),
      respond: ({ params, payload }) =>
        Effect.flatMap(CurrentParticipant, (participantId) =>
          room.respond({ participantId, pollId: params.pollId, answer: payload })
        )
    })
  })
)

const ResultsApiLayer = HttpApiBuilder.group(
  Api,
  "results",
  Effect.fn(function* (handlers) {
    const room = yield* WorkshopRoom

    return handlers.handleAll({
      getResults: ({ params }) => room.getResults(params.pollId)
    })
  })
)

const ParticipantAuthorizationLayer = Layer.effect(
  ParticipantAuthorization,
  Effect.gen(function* () {
    const identity = yield* ParticipantIdentity
    return ParticipantAuthorization.of((httpEffect) =>
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest
        const participantId = yield* identity.identify(request)
        if (Option.isNone(participantId)) {
          return yield* new HttpApiError.Unauthorized()
        }
        return yield* Effect.provideService(httpEffect, CurrentParticipant, participantId.value)
      })
    )
  })
)

const FacilitatorAuthorizationLayer = Layer.effect(
  FacilitatorAuthorization,
  Effect.gen(function* () {
    const identity = yield* FacilitatorIdentity
    return FacilitatorAuthorization.of((httpEffect) =>
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest
        const facilitator = yield* identity.identify(request)
        if (Option.isNone(facilitator)) {
          return yield* new HttpApiError.Unauthorized()
        }
        return yield* Effect.provideService(httpEffect, CurrentFacilitator, facilitator.value)
      })
    )
  })
)

export const ApiLayer = HttpApiBuilder.layer(Api).pipe(
  Layer.provide([FacilitatorApiLayer, ParticipantApiLayer, ResultsApiLayer]),
  Layer.provide([FacilitatorAuthorizationLayer, ParticipantAuthorizationLayer])
)
