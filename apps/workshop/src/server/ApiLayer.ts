/**
 * The server side of the HTTP API. It needs the Workshop room service and a
 * Facilitator identity, so the same Layer runs in the Durable Object and in
 * the tests.
 */
import { Api, CurrentFacilitator, FacilitatorAuthorization } from "@workshop/domain"
import { Effect, Layer, Option } from "effect"
import { HttpServerRequest } from "effect/http"
import { HttpApiBuilder, HttpApiError } from "effect/http-api"
import { FacilitatorIdentity } from "./FacilitatorIdentity.ts"
import { WorkshopRoom } from "./WorkshopRoom.ts"

const FacilitatorApiLayer = HttpApiBuilder.group(
  Api,
  "facilitator",
  Effect.fn(function* (handlers) {
    const room = yield* WorkshopRoom

    return handlers.handleAll({
      listPresentations: () => room.listPresentations,
      createPresentation: ({ payload }) => room.createPresentation(payload),
      addMultipleChoicePoll: ({ params, payload }) =>
        room.addMultipleChoicePoll({ presentationId: params.presentationId, ...payload })
    })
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
  Layer.provide(FacilitatorApiLayer),
  Layer.provide(FacilitatorAuthorizationLayer)
)
