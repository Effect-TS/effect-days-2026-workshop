/**
 * The HTTP API definition, shared by the server, the browser frontend and the
 * test harness. Groups are split by caller.
 */
import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"
import { FacilitatorAuthorization } from "./Facilitator.ts"
import {
  InvalidPoll,
  InvalidPresentation,
  Poll,
  Presentation,
  PresentationId,
  PresentationNotFound
} from "./Polling.ts"

export class FacilitatorApi extends HttpApiGroup.make("facilitator")
  .add(
    HttpApiEndpoint.get("listPresentations", "/presentations", {
      success: Schema.Array(Presentation)
    })
  )
  .add(
    HttpApiEndpoint.post("createPresentation", "/presentations", {
      payload: Schema.Struct({ title: Schema.String }),
      success: Presentation,
      error: InvalidPresentation
    })
  )
  .add(
    HttpApiEndpoint.post("addMultipleChoicePoll", "/presentations/:presentationId/polls", {
      params: { presentationId: PresentationId },
      payload: Schema.Struct({
        question: Schema.String,
        options: Schema.Array(Schema.String)
      }),
      success: Poll,
      error: [InvalidPoll, PresentationNotFound]
    })
  )
  .middleware(FacilitatorAuthorization)
  .prefix("/api/facilitator") {}

export class Api extends HttpApi.make("workshop").add(FacilitatorApi) {}
