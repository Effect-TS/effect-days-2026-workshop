/**
 * The one SQLite-backed Durable Object that holds the whole Workshop
 * (ADR 0003). It owns only state and live fan-out:
 *
 * - the Workshop room service and Embed Keys, on the object's own SQLite
 *   storage through `@effect/sql-sqlite-do`, with real transactions; both
 *   migrate their schema each time the object starts;
 * - the `LiveStreams` hub, which pushes snapshots to every open live stream.
 *
 * Everything is exposed as typed Durable Object RPC methods, called by the
 * stateless Worker (`WorkshopObjectClient.ts`). The HTTP API, auth, static
 * assets and the OTLP relay all stay in the Worker. Domain errors are
 * declared in `errors`, so they cross RPC as real tagged error instances,
 * and each call's spans parent on the Worker span that made it.
 */
import * as Cloudflare from "@alchemy.run/cloudflare"
import { SqliteClient } from "@effect/sql-sqlite-do"
import {
  type CreatedEmbedKey,
  type EmbedKey,
  type EmbedKeyId,
  EmbedKeyNotFound,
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
  type ResultsLiveMessage
} from "@workshop/domain"
import * as Alchemy from "alchemy"
import { Context, Effect, Layer, Result, Scope, type Stream } from "effect"
import type * as Auth from "./Auth.ts"
import { EmbedKeys, EmbedKeysLayer } from "./EmbedKeys.ts"
import * as HttpTracing from "./HttpTracing.ts"
import * as LiveStreams from "./LiveStreams.ts"
import * as WorkshopConfig from "./WorkshopConfig.ts"
import { WorkshopRoom, WorkshopRoomLayer } from "./WorkshopRoom.ts"

/** There is exactly one Workshop, so there is exactly one object, always addressed by this name. */
export const WORKSHOP_OBJECT_NAME = "workshop"

/** The venue is in Livorno: create the object in Western Europe. */
export const WORKSHOP_LOCATION_HINT = "weur"

type Room = WorkshopRoom["Service"]

/**
 * `EmbedKeys.verify`'s result as plain data: an Effect `Result` loses its
 * prototype in the structured clone RPC uses.
 */
export type EmbedKeyVerification =
  | { readonly ok: true; readonly embedKeyId: EmbedKeyId }
  | { readonly ok: false; readonly reason: Auth.AuthReason }

/**
 * The object's RPC methods. Every value crosses RPC as structured-clone or
 * JSON data. RPC only calls methods, so the room's and Embed Keys' plain
 * Effects become zero-argument methods here.
 */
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
  readonly createEmbedKey: () => Effect.Effect<CreatedEmbedKey>
  // @effect-diagnostics-next-line lazyEffect:off
  readonly listEmbedKeys: () => Effect.Effect<ReadonlyArray<EmbedKey>>
  readonly revokeEmbedKey: (
    id: EmbedKeyId
  ) => Effect.Effect<EmbedKey, EmbedKeyNotFound>
  readonly verifyEmbedKey: (
    secret: string
  ) => Effect.Effect<EmbedKeyVerification>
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
        EmbedKeyNotFound
      ]
    }
  )
{}

/** The object's implementation, provided by the Worker that hosts it. */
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
        Layer.mergeAll(WorkshopRoomLayer, EmbedKeysLayer).pipe(
          // `storage` (not just `storage.sql`) gives the client real transactions.
          Layer.provide(SqliteClient.layer({ storage: state.raw.storage })),
          Layer.provide(Layer.succeed(WorkshopConfig.WorkshopConfig, config))
        ),
        instanceScope
      )
      const room = Context.get(services, WorkshopRoom)
      const embedKeys = Context.get(services, EmbedKeys)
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
        createEmbedKey: () => embedKeys.create,
        listEmbedKeys: () => embedKeys.list,
        revokeEmbedKey: embedKeys.revoke,
        verifyEmbedKey: (secret) =>
          Effect.map(
            embedKeys.verify(secret),
            Result.match({
              onSuccess: (embedKeyId): EmbedKeyVerification => ({
                ok: true,
                embedKeyId
              }),
              onFailure: (reason): EmbedKeyVerification => ({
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
    // The init Effect is the object's entry point: Alchemy reads the per-event telemetry layer from here.
    // @effect-diagnostics-next-line strictEffectProvide:off
    Effect.provide(Alchemy.Telemetry.layer(HttpTracing.EventLayer))
  )
)
