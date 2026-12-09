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
import { Clock, Context, Effect, Layer, Scope, type Stream } from "effect"
import { FetchHttpClient } from "effect/http"
import { AuthRejected } from "./Auth.ts"
import * as ClusterEngine from "./ClusterEngine.ts"
import * as HttpTracing from "./HttpTracing.ts"
import * as LiveUpdates from "./LiveUpdates.ts"
import * as PollTimer from "./PollTimer.ts"
import { PresenterTokens, PresenterTokensLayer } from "./PresenterTokens.ts"
import * as ResultsSink from "./ResultsSink.ts"
import * as TimedPoll from "./TimedPoll.ts"
import * as TimedPolls from "./TimedPolls.ts"
import * as WakeAlarm from "./WakeAlarm.ts"
import * as WorkshopConfig from "./WorkshopConfig.ts"
import { WorkshopRoom, WorkshopRoomLayer } from "./WorkshopRoom.ts"

// Bump the version to start an empty Durable Object. That's how a change to
// `migrations/` reaches a deployed schema; the old one's data is left behind,
// unreachable.
export const WORKSHOP_OBJECT_NAME = "workshop-room-v3"

// The venue is in Livorno, so place the Durable Object in western Europe.
export const WORKSHOP_LOCATION_HINT = "weur"

type Room = WorkshopRoom["Service"]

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
  readonly startTimer: Room["startTimer"]
  readonly closePoll: Room["closePoll"]
  readonly closeTimedPoll: Room["closeTimedPoll"]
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
  ) => Effect.Effect<PresenterTokenId, AuthRejected>
  readonly subscribeParticipant: (
    participant: Participant
  ) => Effect.Effect<Stream.Stream<ParticipantLiveMessage>, JoinCodeChanged>
  readonly subscribePoll: (
    pollId: PollId
  ) => Effect.Effect<Stream.Stream<ResultsLiveMessage>, PollNotFound>
  readonly subscribePresentation: (
    presentationId: PresentationId
  ) => Effect.Effect<Stream.Stream<PresenterLiveMessage>, PresentationNotFound>
  readonly startTimedPoll: TimedPolls.TimedPolls["Service"]["start"]
  /**
   * The object's alarm. Alchemy dispatches it as a lifecycle handler, never
   * over RPC, so the Worker never calls it even though the stub's type lists it.
   */
  readonly alarm?: Cloudflare.DurableObjectShape["alarm"]
  /** Resets the object: the call itself fails, which the caller expects. */
  // @effect-diagnostics-next-line lazyEffect:off
  readonly evict: () => Effect.Effect<void>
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
        PresenterTokenNotFound,
        AuthRejected
      ]
    }
  )
{}

export const WorkshopObjectLive = WorkshopObject.make(
  Effect.gen(function*() {
    const state = yield* Cloudflare.DurableObjectState
    // Read in the Init phase, so Alchemy binds `JOIN_CODE` (the starting Join Code) at deploy time.
    const config = yield* WorkshopConfig.config.pipe(Effect.orDie)
    const webhookUrl = yield* ResultsSink.webhookUrl.pipe(Effect.orDie)

    // The Init phase returns the per-activation Effect, so returning it unyielded is intended.
    // @effect-diagnostics-next-line returnEffectInGen:off
    return Effect.gen(function*() {
      // The scope this Effect runs in closes once the object is constructed,
      // which would unregister the hub's change listener. The services live
      // as long as the in-memory instance does, so they get a scope of their own.
      const instanceScope = yield* Scope.make()
      const wakeAlarm = WakeAlarm.make(state.raw.storage)
      const services = yield* Layer.buildWithScope(
        Layer.merge(PollTimer.layer, TimedPoll.layer).pipe(
          // The journal and clocks live in this object's SQLite, so an
          // evicted run resumes when the alarm wakes the object.
          Layer.provide(ClusterEngine.layer),
          Layer.provide(
            ResultsSink.layerFromUrl(webhookUrl).pipe(
              Layer.provide(FetchHttpClient.layer)
            )
          ),
          Layer.provideMerge(
            Layer.mergeAll(WorkshopRoomLayer, PresenterTokensLayer)
          ),
          // `storage` (not just `storage.sql`) gives the client real transactions.
          Layer.provide(SqliteClient.layer({ storage: state.raw.storage })),
          Layer.provide(Layer.succeed(WorkshopConfig.WorkshopConfig, config))
        ),
        instanceScope
      ).pipe(
        // Alchemy builds telemetry exporters per event, and this build runs
        // outside any event. Fibers the services fork here (the workflow
        // engine's) would otherwise get a tracer that exports nothing, so
        // they get exporters that live as long as the instance.
        Alchemy.Telemetry.provideProcessTelemetry(),
        Scope.provide(instanceScope)
      )
      const room = Context.get(services, WorkshopRoom)
      const presenterTokens = Context.get(services, PresenterTokens)
      // Like the live flushes below, a timer runs past the RPC call that
      // started it, so `waitUntil` holds that call's event open until it ends.
      const timedPolls = TimedPolls.make({
        room,
        timer: Context.get(services, PollTimer.PollTimer),
        schedule: (effect) =>
          state.waitUntil(effect).pipe(
            // @effect-diagnostics-next-line strictEffectProvide:off
            Effect.provide(Alchemy.RuntimeContext.phantom)
          ),
        evict: state.abort("POST /api/dev/evict").pipe(
          // @effect-diagnostics-next-line strictEffectProvide:off
          Effect.provide(Alchemy.RuntimeContext.phantom)
        )
      })
      const live = yield* LiveUpdates.make({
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
        startTimer: room.startTimer,
        closePoll: room.closePoll,
        closeTimedPoll: room.closeTimedPoll,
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
        verifyPresenterToken: presenterTokens.verify,
        subscribeParticipant: live.participant,
        subscribePoll: live.poll,
        subscribePresentation: live.presentation,
        // Wake the object when the time limit is up, in case it's evicted
        // before then.
        startTimedPoll: Effect.fnUntraced(function*(input) {
          yield* timedPolls.start(input)
          const now = yield* Clock.currentTimeMillis
          yield* wakeAlarm.armBy(now + input.seconds * 1000 + 500)
        }),
        alarm: () => wakeAlarm.onAlarm,
        evict: () => timedPolls.evict
      } satisfies WorkshopObjectShape
    })
  }).pipe(
    // Alchemy reads the per-event telemetry layer from the init Effect.
    // @effect-diagnostics-next-line strictEffectProvide:off
    Effect.provide(Alchemy.Telemetry.layer(HttpTracing.EventLayer))
  )
)
