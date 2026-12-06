import { Schema } from "effect"
import {
  HttpApi,
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema
} from "effect/http-api"
import {
  CreatedPresenterToken,
  DECK_API_PREFIX,
  DeckJoinInfo,
  PresenterToken,
  PresenterTokenAuthorization,
  PresenterTokenId,
  PresenterTokenNotFound
} from "./Deck.ts"
import { FacilitatorAuthorization } from "./Facilitator.ts"
import {
  LIVE_KEEP_ALIVE,
  ParticipantLiveMessage,
  PresenterLiveMessage,
  PresenterSnapshot,
  ResultsLiveMessage
} from "./Live.ts"
import {
  InvalidJoinCode,
  InvalidResponse,
  ParticipantAuthorization,
  ParticipantId,
  ParticipantRemoved,
  ParticipantSnapshot,
  ParticipantSummary,
  PollNotActive,
  ResponseInput
} from "./Participant.ts"
import {
  InvalidPoll,
  InvalidPresentation,
  Poll,
  PollHasResponses,
  PollId,
  PollNotFound,
  Presentation,
  PresentationId,
  PresentationNotFound,
  ResultsSnapshot,
  TimedPollSeconds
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
    HttpApiEndpoint.patch(
      "renamePresentation",
      "/presentations/:presentationId",
      {
        params: { presentationId: PresentationId },
        payload: Schema.Struct({ title: Schema.String }),
        success: Presentation,
        error: [InvalidPresentation, PresentationNotFound]
      }
    )
  )
  .add(
    HttpApiEndpoint.delete(
      "deletePresentation",
      "/presentations/:presentationId",
      {
        params: { presentationId: PresentationId },
        error: PresentationNotFound
      }
    )
  )
  .add(
    HttpApiEndpoint.get(
      "getPresenter",
      "/presentations/:presentationId/presenter",
      {
        params: { presentationId: PresentationId },
        success: PresenterSnapshot,
        error: PresentationNotFound
      }
    )
  )
  .add(
    HttpApiEndpoint.put("changeJoinCode", "/join-code", {
      payload: Schema.Struct({ joinCode: Schema.String }),
      error: InvalidJoinCode
    })
  )
  .add(
    HttpApiEndpoint.post(
      "addMultipleChoicePoll",
      "/presentations/:presentationId/polls",
      {
        params: { presentationId: PresentationId },
        payload: Schema.Struct({
          question: Schema.String,
          options: Schema.Array(Schema.String)
        }),
        success: Poll,
        error: [InvalidPoll, PresentationNotFound]
      }
    )
  )
  .add(
    HttpApiEndpoint.post(
      "addWordCloudPoll",
      "/presentations/:presentationId/word-cloud-polls",
      {
        params: { presentationId: PresentationId },
        payload: Schema.Struct({ question: Schema.String }),
        success: Poll,
        error: [InvalidPoll, PresentationNotFound]
      }
    )
  )
  .add(
    HttpApiEndpoint.put(
      "reorderPolls",
      "/presentations/:presentationId/polls/order",
      {
        params: { presentationId: PresentationId },
        payload: Schema.Struct({ pollIds: Schema.Array(PollId) }),
        success: Presentation,
        error: [InvalidPoll, PresentationNotFound]
      }
    )
  )
  .add(
    HttpApiEndpoint.patch("editPoll", "/polls/:pollId", {
      params: { pollId: PollId },
      payload: Schema.Struct({
        question: Schema.String,
        options: Schema.Array(Schema.String)
      }),
      success: Poll,
      error: [InvalidPoll, PollHasResponses, PollNotFound]
    })
  )
  .add(
    HttpApiEndpoint.delete("deletePoll", "/polls/:pollId", {
      params: { pollId: PollId },
      error: PollNotFound
    })
  )
  .add(
    HttpApiEndpoint.post("activatePoll", "/polls/:pollId/activate", {
      params: { pollId: PollId },
      success: Poll,
      error: PollNotFound
    })
  )
  .add(
    HttpApiEndpoint.post("closePoll", "/polls/:pollId/close", {
      params: { pollId: PollId },
      success: Poll,
      error: PollNotFound
    })
  )
  .add(
    HttpApiEndpoint.post("clearResponses", "/polls/:pollId/clear-responses", {
      params: { pollId: PollId },
      success: Poll,
      error: PollNotFound
    })
  )
  .add(
    HttpApiEndpoint.post("hideEntry", "/polls/:pollId/hidden-entries", {
      params: { pollId: PollId },
      payload: Schema.Struct({ text: Schema.String }),
      success: ResultsSnapshot,
      error: [InvalidPoll, PollNotFound]
    })
  )
  .add(
    HttpApiEndpoint.put("setHiddenResults", "/polls/:pollId/hidden-results", {
      params: { pollId: PollId },
      payload: Schema.Struct({ hiddenResults: Schema.Boolean }),
      success: Poll,
      error: PollNotFound
    })
  )
  .add(
    HttpApiEndpoint.post("revealResults", "/polls/:pollId/reveal-results", {
      params: { pollId: PollId },
      success: Poll,
      error: PollNotFound
    })
  )
  .add(
    HttpApiEndpoint.post("startTimedPoll", "/polls/:pollId/timer", {
      params: { pollId: PollId },
      payload: Schema.Struct({ seconds: TimedPollSeconds }),
      success: HttpApiSchema.Empty(202),
      error: PollNotFound
    })
  )
  .add(
    HttpApiEndpoint.get("listParticipants", "/participants", {
      success: Schema.Array(ParticipantSummary)
    })
  )
  .add(
    HttpApiEndpoint.delete(
      "removeParticipant",
      "/participants/:participantId",
      {
        params: { participantId: ParticipantId }
      }
    )
  )
  .add(
    HttpApiEndpoint.get("listPresenterTokens", "/presenter-tokens", {
      success: Schema.Array(PresenterToken)
    })
  )
  .add(
    HttpApiEndpoint.post("createPresenterToken", "/presenter-tokens", {
      success: CreatedPresenterToken
    })
  )
  .add(
    HttpApiEndpoint.post(
      "revokePresenterToken",
      "/presenter-tokens/:presenterTokenId/revoke",
      {
        params: { presenterTokenId: PresenterTokenId },
        success: PresenterToken,
        error: PresenterTokenNotFound
      }
    )
  )
  .middleware(FacilitatorAuthorization)
  .prefix("/api/facilitator")
{}

export class ParticipantApi extends HttpApiGroup.make("participant")
  .add(
    HttpApiEndpoint.post("join", "/join", {
      payload: Schema.Struct({ joinCode: Schema.String }),
      error: InvalidJoinCode
    })
  )
  .add(
    HttpApiEndpoint.get("getSnapshot", "/snapshot", {
      success: ParticipantSnapshot,
      error: HttpApiError.Unauthorized
    }).middleware(ParticipantAuthorization)
  )
  .add(
    HttpApiEndpoint.put("respond", "/polls/:pollId/response", {
      params: { pollId: PollId },
      payload: ResponseInput,
      success: ParticipantSnapshot,
      error: [
        PollNotFound,
        PollNotActive,
        InvalidResponse,
        ParticipantRemoved,
        HttpApiError.Unauthorized
      ]
    }).middleware(ParticipantAuthorization)
  )
  .prefix("/api/participant")
{}

export class ResultsApi extends HttpApiGroup.make("results")
  .add(
    HttpApiEndpoint.get("getResults", "/polls/:pollId", {
      params: { pollId: PollId },
      success: ResultsSnapshot,
      error: PollNotFound
    })
  )
  .prefix("/api/results")
{}

/**
 * Answers CORS requests from any origin: safe only because the Presenter Token
 * bearer token is the credential, never a cookie.
 */
export class DeckApi extends HttpApiGroup.make("deck")
  .add(
    HttpApiEndpoint.get("getJoinInfo", "/join", {
      success: DeckJoinInfo
    })
  )
  .add(
    HttpApiEndpoint.get("listPresentations", "/presentations", {
      success: Schema.Array(Presentation)
    })
  )
  .add(
    HttpApiEndpoint.post("activatePoll", "/polls/:pollId/activate", {
      params: { pollId: PollId },
      success: Poll,
      error: PollNotFound
    })
  )
  .add(
    HttpApiEndpoint.post("closePoll", "/polls/:pollId/close", {
      params: { pollId: PollId },
      success: Poll,
      error: PollNotFound
    })
  )
  .middleware(PresenterTokenAuthorization)
  .prefix(DECK_API_PREFIX)
{}

export class LiveApi extends HttpApiGroup.make("live")
  .add(
    HttpApiEndpoint.get("participant", "/participant", {
      success: HttpApiSchema.StreamSse({
        data: ParticipantLiveMessage,
        keepAlive: LIVE_KEEP_ALIVE
      }),
      error: HttpApiError.Unauthorized
    }).middleware(ParticipantAuthorization)
  )
  .add(
    HttpApiEndpoint.get("poll", "/polls/:pollId", {
      params: { pollId: PollId },
      success: HttpApiSchema.StreamSse({
        data: ResultsLiveMessage,
        keepAlive: LIVE_KEEP_ALIVE
      }),
      error: PollNotFound
    })
  )
  .add(
    HttpApiEndpoint.get("presentation", "/presentations/:presentationId", {
      params: { presentationId: PresentationId },
      success: HttpApiSchema.StreamSse({
        data: PresenterLiveMessage,
        keepAlive: LIVE_KEEP_ALIVE
      }),
      error: PresentationNotFound
    }).middleware(FacilitatorAuthorization)
  )
  .prefix("/api/live")
{}

/**
 * Only `alchemy dev` serves these; elsewhere they answer 404. They are
 * declared here so their server spans get route names.
 */
export class DevApi extends HttpApiGroup.make("dev")
  .add(
    HttpApiEndpoint.post("receiveWebhook", "/webhook", {
      // Header names arrive lowercased: this is `Idempotency-Key`.
      headers: { "idempotency-key": Schema.optional(Schema.String) },
      payload: ResultsSnapshot,
      error: HttpApiError.NotFound
    })
  )
  .add(
    HttpApiEndpoint.post("evict", "/evict", {
      success: HttpApiSchema.Empty(202),
      error: HttpApiError.NotFound
    })
  )
  .prefix("/api/dev")
{}

export class Api extends HttpApi.make("workshop")
  .add(FacilitatorApi)
  .add(ParticipantApi)
  .add(ResultsApi)
  .add(DeckApi)
  .add(LiveApi)
  .add(DevApi)
{}
