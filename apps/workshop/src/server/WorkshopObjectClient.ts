import type { DurableObjectStub } from "@alchemy.run/cloudflare"
import { RpcCallError } from "alchemy/Rpc"
import { Cause, Effect, Layer, Predicate, Stream } from "effect"
import { LiveUpdates } from "./LiveUpdates.ts"
import { PresenterTokens } from "./PresenterTokens.ts"
import { TimedPolls } from "./TimedPolls.ts"
import type { WorkshopObject } from "./WorkshopObject.ts"
import { WorkshopRoom } from "./WorkshopRoom.ts"

type Stub = DurableObjectStub<WorkshopObject>

export const layer = (object: () => Stub) => {
  const forward = <Args extends ReadonlyArray<unknown>, A, E>(
    method: (stub: Stub) => (...args: Args) => Effect.Effect<A, E>
  ): (...args: Args) => Effect.Effect<A, E> =>
    Effect.fnUntraced(function*(...args: Args) {
      return yield* method(object())(...args).pipe(
        Effect.catchIf(Predicate.isTagged("RpcCallError"), Effect.die)
      )
    })

  const forwardStream = <K, M, E>(
    method: (stub: Stub) => (key: K) => Effect.Effect<Stream.Stream<M>, E>
  ) => {
    const open = forward(method)
    return Effect.fnUntraced(function*(key: K) {
      const stream = yield* open(key)

      return stream.pipe(
        Stream.catchCause((cause) =>
          Stream.fromEffect(
            Effect.logWarning("WorkshopObject dropped a live stream", cause)
          ).pipe(Stream.drain)
        )
      )
    })
  }

  const listPresentations = forward((stub) => stub.listPresentations)
  const getParticipantSnapshots = forward((stub) =>
    stub.getParticipantSnapshots
  )
  const listParticipants = forward((stub) => stub.listParticipants)
  const getJoinCode = forward((stub) => stub.getJoinCode)
  const createPresenterToken = forward((stub) => stub.createPresenterToken)
  const listPresenterTokens = forward((stub) => stub.listPresenterTokens)

  return Layer.mergeAll(
    Layer.succeed(
      WorkshopRoom,
      WorkshopRoom.of({
        listPresentations: Effect.suspend(listPresentations),
        createPresentation: forward((stub) => stub.createPresentation),
        renamePresentation: forward((stub) => stub.renamePresentation),
        deletePresentation: forward((stub) => stub.deletePresentation),
        addMultipleChoicePoll: forward((stub) => stub.addMultipleChoicePoll),
        addWordCloudPoll: forward((stub) => stub.addWordCloudPoll),
        reorderPolls: forward((stub) => stub.reorderPolls),
        editPoll: forward((stub) => stub.editPoll),
        deletePoll: forward((stub) => stub.deletePoll),
        activatePoll: forward((stub) => stub.activatePoll),
        startTimer: forward((stub) => stub.startTimer),
        closePoll: forward((stub) => stub.closePoll),
        closeTimedPoll: forward((stub) => stub.closeTimedPoll),
        clearResponses: forward((stub) => stub.clearResponses),
        hideEntry: forward((stub) => stub.hideEntry),
        setHiddenResults: forward((stub) => stub.setHiddenResults),
        revealResults: forward((stub) => stub.revealResults),
        getResults: forward((stub) => stub.getResults),
        respond: forward((stub) => stub.respond),
        listParticipants: Effect.suspend(listParticipants),
        removeParticipant: forward((stub) => stub.removeParticipant),
        getParticipantSnapshot: forward((stub) => stub.getParticipantSnapshot),
        // Structured clone takes arrays and Maps, not any iterable.
        getParticipantSnapshots: Effect.fnUntraced(function*(participantIds) {
          return yield* getParticipantSnapshots(Array.from(participantIds))
        }),
        getJoinCode: Effect.suspend(getJoinCode),
        verifyJoinCode: forward((stub) => stub.verifyJoinCode),
        changeJoinCode: forward((stub) => stub.changeJoinCode),
        getPresenterSnapshot: forward((stub) => stub.getPresenterSnapshot),
        onChange: Effect.fnUntraced(function*() {
          return yield* Effect.die(
            new Error(
              "Workshop changes are only observable inside WorkshopObject"
            )
          )
        })
      })
    ),
    Layer.succeed(
      PresenterTokens,
      PresenterTokens.of({
        create: Effect.suspend(createPresenterToken),
        list: Effect.suspend(listPresenterTokens),
        revoke: forward((stub) => stub.revokePresenterToken),
        verify: forward((stub) => stub.verifyPresenterToken)
      })
    ),
    Layer.succeed(
      LiveUpdates,
      LiveUpdates.of({
        participant: forwardStream((stub) => stub.subscribeParticipant),
        poll: forwardStream((stub) => stub.subscribePoll),
        presentation: forwardStream((stub) => stub.subscribePresentation)
      })
    ),
    Layer.succeed(
      TimedPolls,
      TimedPolls.of({
        start: forward((stub) => stub.startTimedPoll),
        // The abort resets the object mid-call, so the call always fails
        // with an RpcCallError, which the stub's types don't show.
        evict: Effect.suspend(() => object().evict()).pipe(
          Effect.catchCauseIf(
            (cause) => Cause.squash(cause) instanceof RpcCallError,
            () => Effect.void
          )
        )
      })
    )
  )
}
