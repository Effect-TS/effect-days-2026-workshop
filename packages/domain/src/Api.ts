/**
 * The HTTP API definition, shared by the server, the browser frontend and the
 * test harness. Groups are split by caller.
 */
import { Schema } from "effect"
import {
  HttpApi,
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema
} from "effect/http-api"
import {
  CreatedEmbedKey,
  EMBED_API_PREFIX,
  EmbedJoinInfo,
  EmbedKey,
  EmbedKeyAuthorization,
  EmbedKeyId,
  EmbedKeyNotFound
} from "./Embed.ts"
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
  ResultsSnapshot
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
    HttpApiEndpoint.get("listEmbedKeys", "/embed-keys", {
      success: Schema.Array(EmbedKey)
    })
  )
  .add(
    HttpApiEndpoint.post("createEmbedKey", "/embed-keys", {
      success: CreatedEmbedKey
    })
  )
  .add(
    HttpApiEndpoint.post("revokeEmbedKey", "/embed-keys/:embedKeyId/revoke", {
      params: { embedKeyId: EmbedKeyId },
      success: EmbedKey,
      error: EmbedKeyNotFound
    })
  )
  .middleware(FacilitatorAuthorization)
  .prefix("/api/facilitator")
{}

/**
 * Joining needs no Participant cookie (it sets one); every other Participant
 * endpoint is guarded by `ParticipantAuthorization`. Those endpoints also
 * answer `Unauthorized` themselves when the cookie is for an earlier Join
 * Code, which only the Workshop's state can tell.
 */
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

/** Public: anyone may read a Poll's results. */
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
 * Embed control: a Slidev deck lists the Presentations to bind to, reads the
 * Join Code, and activates or closes a Poll, with an Embed Key as a bearer
 * token. These endpoints answer CORS requests from any
 * origin: the Embed Key is the only credential, never a cookie.
 */
export class EmbedApi extends HttpApiGroup.make("embed")
  .add(
    HttpApiEndpoint.get("getJoinInfo", "/join", {
      success: EmbedJoinInfo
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
  .middleware(EmbedKeyAuthorization)
  .prefix(EMBED_API_PREFIX)
{}

/**
 * Live updates as Server-Sent Events, one stream per role. Each stream starts
 * with the current snapshot and then sends a new one after each relevant
 * change. Auth and not-found are answered with a plain error response before
 * any stream starts.
 */
export class LiveApi extends HttpApiGroup.make("live")
  .add(
    HttpApiEndpoint.get("participant", "/participant", {
      success: HttpApiSchema.StreamSse({
        data: ParticipantLiveMessage,
        keepAlive: LIVE_KEEP_ALIVE
      }),
      // Also when the Join Code changed since the Participant joined.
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

export class Api extends HttpApi.make("workshop")
  .add(FacilitatorApi)
  .add(ParticipantApi)
  .add(ResultsApi)
  .add(EmbedApi)
  .add(LiveApi)
{}
