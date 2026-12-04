import * as Cloudflare from "@alchemy.run/cloudflare"
import { SqliteClient } from "@effect/sql-sqlite-do"
import {
  type CreatedPresenterToken,
  InvalidJoinCode,
  InvalidPoll,
  InvalidPresentation,
  InvalidResponse,
  JoinCodeChanged,
  type Participant,
  type ParticipantId,
  type ParticipantLiveMessage,
  ParticipantRemoved,
  type ParticipantSnapshot,
  PollHasResponses,
  type PollId,
  PollNotActive,
  PollNotFound,
  type PresentationId,
  PresentationNotFound,
  type PresenterLiveMessage,
  type PresenterToken,
  type PresenterTokenId,
  PresenterTokenNotFound,
  type ResultsLiveMessage
} from "@workshop/domain"
import * as Alchemy from "alchemy"
import { Context, Effect, Layer, Result, Scope, type Stream } from "effect"
import type * as Auth from "./Auth.ts"
import * as HttpTracing from "./HttpTracing.ts"
import * as LiveStreams from "./LiveStreams.ts"
import { PresenterTokens, PresenterTokensLayer } from "./PresenterTokens.ts"
import * as WorkshopConfig from "./WorkshopConfig.ts"
import { WorkshopRoom, WorkshopRoomLayer } from "./WorkshopRoom.ts"

// Renaming it starts an empty Durable Object; the old one's data is left
// behind, unreachable.
export const WORKSHOP_OBJECT_NAME = "workshop-room"

// The venue is in Livorno, so place the Durable Object in western Europe.
export const WORKSHOP_LOCATION_HINT = "weur"

type Room = WorkshopRoom["Service"]

// An Effect `Result` loses its prototype in the structured clone RPC uses.
export type PresenterTokenVerification =
  | { readonly ok: true; readonly presenterTokenId: PresenterTokenId }
  | { readonly ok: false; readonly reason: Auth.AuthReason }

// RPC only calls methods, so plain Effects become zero-argument methods.
export interface WorkshopObjectShape {
  // @effect-diagnostics-next-line lazyEffect:off
  readonly listPresentations: () => Room["listPresentations"]
  readonly createPresentation: Room["createPresentation"]
  readonly renamePresentation: Room["renamePresentation"]
  readonly deletePresentation: Room["deletePresentation"]
  readonly addMultipleChoicePoll: Room["addMultipleChoicePoll"]
  readonly addWordCloudPoll: Room["addWordCloudPoll"]
  readonly reorderPolls: Room["reorderPolls"]
  readonly editPoll: Room["editPoll"]
  readonly deletePoll: Room["deletePoll"]
  readonly activatePoll: Room["activatePoll"]
  readonly closePoll: Room["closePoll"]
  readonly clearResponses: Room["clearResponses"]
  readonly hideEntry: Room["hideEntry"]
  readonly setHiddenResults: Room["setHiddenResults"]
  readonly revealResults: Room["revealResults"]
  readonly getResults: Room["getResults"]
  readonly respond: Room["respond"]
  // @effect-diagnostics-next-line lazyEffect:off
  readonly listParticipants: () => Room["listParticipants"]
  readonly removeParticipant: Room["removeParticipant"]
  readonly getParticipantSnapshot: Room["getParticipantSnapshot"]
  readonly getParticipantSnapshots: (
    participantIds: ReadonlyArray<ParticipantId>
  ) => Effect.Effect<ReadonlyMap<ParticipantId, ParticipantSnapshot>>
  // @effect-diagnostics-next-line lazyEffect:off
  readonly getJoinCode: () => Room["getJoinCode"]
  readonly verifyJoinCode: Room["verifyJoinCode"]
  readonly changeJoinCode: Room["changeJoinCode"]
  readonly getPresenterSnapshot: Room["getPresenterSnapshot"]
  // @effect-diagnostics-next-line lazyEffect:off
  readonly createPresenterToken: () => Effect.Effect<CreatedPresenterToken>
  // @effect-diagnostics-next-line lazyEffect:off
  readonly listPresenterTokens: () => Effect.Effect<
    ReadonlyArray<PresenterToken>
  >
  readonly revokePresenterToken: (
    id: PresenterTokenId
  ) => Effect.Effect<PresenterToken, PresenterTokenNotFound>
  readonly verifyPresenterToken: (
    secret: string
  ) => Effect.Effect<PresenterTokenVerification>
  readonly subscribeParticipant: (
    participant: Participant
  ) => Effect.Effect<Stream.Stream<ParticipantLiveMessage>, JoinCodeChanged>
  readonly subscribePoll: (
    pollId: PollId
  ) => Effect.Effect<Stream.Stream<ResultsLiveMessage>, PollNotFound>
  readonly subscribePresentation: (
    presentationId: PresentationId
  ) => Effect.Effect<Stream.Stream<PresenterLiveMessage>, PresentationNotFound>
}

export class WorkshopObject
  extends Cloudflare.DurableObject<WorkshopObject, WorkshopObjectShape>()(
    "WorkshopObject",
    {
      errors: [
        PresentationNotFound,
        PollNotFound,
        InvalidPoll,
        InvalidPresentation,
        PollHasResponses,
        InvalidResponse,
        PollNotActive,
        ParticipantRemoved,
        InvalidJoinCode,
        JoinCodeChanged,
        PresenterTokenNotFound
      ]
    }
  )
{}

export const WorkshopObjectLive = WorkshopObject.make(
  Effect.gen(function*() {
    const state = yield* Cloudflare.DurableObjectState
    // Read in the Init phase, so Alchemy binds `JOIN_CODE` (the starting Join Code) at deploy time.
    const config = yield* WorkshopConfig.config.pipe(Effect.orDie)

    // The Init phase returns the per-activation Effect, so returning it unyielded is intended.
    // @effect-diagnostics-next-line returnEffectInGen:off
    return Effect.gen(function*() {
      // The scope this Effect runs in closes once the object is constructed,
      // which would unregister the hub's change listener. The services live
      // as long as the in-memory instance does, so they get a scope of their own.
      const instanceScope = yield* Scope.make()
      const services = yield* Layer.buildWithScope(
        Layer.mergeAll(WorkshopRoomLayer, PresenterTokensLayer).pipe(
          // `storage` (not just `storage.sql`) gives the client real transactions.
          Layer.provide(SqliteClient.layer({ storage: state.raw.storage })),
          Layer.provide(Layer.succeed(WorkshopConfig.WorkshopConfig, config))
        ),
        instanceScope
      )
      const room = Context.get(services, WorkshopRoom)
      const presenterTokens = Context.get(services, PresenterTokens)
      const live = yield* LiveStreams.make({
        room,
        // Flushes start from the RPC call that made the change, which is where
        // `waitUntil` runs; its `RuntimeContext` requirement is only a marker.
        schedule: (effect) =>
          state.waitUntil(effect).pipe(
            // @effect-diagnostics-next-line strictEffectProvide:off
            Effect.provide(Alchemy.RuntimeContext.phantom)
          )
      }).pipe(Scope.provide(instanceScope))

      return {
        listPresentations: () => room.listPresentations,
        createPresentation: room.createPresentation,
        renamePresentation: room.renamePresentation,
        deletePresentation: room.deletePresentation,
        addMultipleChoicePoll: room.addMultipleChoicePoll,
        addWordCloudPoll: room.addWordCloudPoll,
        reorderPolls: room.reorderPolls,
        editPoll: room.editPoll,
        deletePoll: room.deletePoll,
        activatePoll: room.activatePoll,
        closePoll: room.closePoll,
        clearResponses: room.clearResponses,
        hideEntry: room.hideEntry,
        setHiddenResults: room.setHiddenResults,
        revealResults: room.revealResults,
        getResults: room.getResults,
        respond: room.respond,
        listParticipants: () => room.listParticipants,
        removeParticipant: room.removeParticipant,
        getParticipantSnapshot: room.getParticipantSnapshot,
        getParticipantSnapshots: room.getParticipantSnapshots,
        getJoinCode: () => room.getJoinCode,
        verifyJoinCode: room.verifyJoinCode,
        changeJoinCode: room.changeJoinCode,
        getPresenterSnapshot: room.getPresenterSnapshot,
        createPresenterToken: () => presenterTokens.create,
        listPresenterTokens: () => presenterTokens.list,
        revokePresenterToken: presenterTokens.revoke,
        verifyPresenterToken: (secret) =>
          Effect.map(
            presenterTokens.verify(secret),
            Result.match({
              onSuccess: (presenterTokenId): PresenterTokenVerification => ({
                ok: true,
                presenterTokenId
              }),
              onFailure: (reason): PresenterTokenVerification => ({
                ok: false,
                reason
              })
            })
          ),
        subscribeParticipant: live.participant,
        subscribePoll: live.poll,
        subscribePresentation: live.presentation
      } satisfies WorkshopObjectShape
    })
  }).pipe(
    // Alchemy reads the per-event telemetry layer from the init Effect.
    // @effect-diagnostics-next-line strictEffectProvide:off
    Effect.provide(Alchemy.Telemetry.layer(HttpTracing.EventLayer))
  )
)
