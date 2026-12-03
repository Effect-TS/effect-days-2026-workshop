/**
 * The Worker's view of `WorkshopObject`: the `WorkshopRoom`, `EmbedKeys` and
 * `LiveStreams` services that `ApiLayer` needs, each call forwarded to the one
 * Workshop object over Durable Object RPC.
 *
 * Declared domain errors arrive as real tagged errors (`WorkshopObject`'s
 * `errors`). A failed call itself (the object unreachable or reset) is a
 * defect, answered with a 500. A live stream the object drops (a redeploy)
 * ends, and the browser reconnects.
 */
import type { DurableObjectStub } from "@alchemy.run/cloudflare"
import { Effect, Layer, Predicate, Result, Stream } from "effect"
import { EmbedKeys } from "./EmbedKeys.ts"
import { LiveStreams } from "./LiveStreams.ts"
import type { WorkshopObject } from "./WorkshopObject.ts"
import { WorkshopRoom } from "./WorkshopRoom.ts"

type Stub = DurableObjectStub<WorkshopObject>

/** Provides the three services, calling the object `object` returns (a fresh stub per call). */
export const layer = (object: () => Stub) => {
  /** Calls the object's `method`, with a failed call (not a declared error) turned into a defect. */
  const forward = <Args extends ReadonlyArray<unknown>, A, E>(
    method: (stub: Stub) => (...args: Args) => Effect.Effect<A, E>
  ): (...args: Args) => Effect.Effect<A, E> =>
    Effect.fnUntraced(function*(...args: Args) {
      return yield* method(object())(...args).pipe(
        Effect.catchIf(Predicate.isTagged("RpcCallError"), Effect.die)
      )
    })

  /** Forwards a live stream, ending it when the object drops it so the browser reconnects. */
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
  const createEmbedKey = forward((stub) => stub.createEmbedKey)
  const listEmbedKeys = forward((stub) => stub.listEmbedKeys)
  const verifyEmbedKey = forward((stub) => stub.verifyEmbedKey)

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
        closePoll: forward((stub) => stub.closePoll),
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
        // Changes happen, and are fanned out, inside the object.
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
      EmbedKeys,
      EmbedKeys.of({
        create: Effect.suspend(createEmbedKey),
        list: Effect.suspend(listEmbedKeys),
        revoke: forward((stub) => stub.revokeEmbedKey),
        verify: Effect.fnUntraced(function*(secret) {
          const verification = yield* verifyEmbedKey(secret)

          return verification.ok
            ? Result.succeed(verification.embedKeyId)
            : Result.fail(verification.reason)
        })
      })
    ),
    Layer.succeed(
      LiveStreams,
      LiveStreams.of({
        participant: forwardStream((stub) => stub.subscribeParticipant),
        poll: forwardStream((stub) => stub.subscribePoll),
        presentation: forwardStream((stub) => stub.subscribePresentation)
      })
    )
  )
}
