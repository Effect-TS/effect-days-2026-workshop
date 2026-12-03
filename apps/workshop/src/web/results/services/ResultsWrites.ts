import type { ParticipantResponse, PollId, ResultsSnapshot } from "@workshop/domain"
import { Context, Effect, Exit, Layer, Predicate, PubSub, Stream } from "effect"
import { ResultsOverlay } from "./ResultsOverlay.ts"

/**
 * This Participant's answers, laid over `LiveResults` until the server's
 * results count them (see `ResultsOverlay.ts`). `Respond` wraps each write in
 * `track`, and `follow` turns a Poll's server snapshots into the ones to
 * show, emitting again whenever a write starts or settles. One instance must
 * back both (see the Participant page).
 */
export class ResultsWrites extends Context.Service<
  ResultsWrites,
  {
    readonly track: (
      pollId: PollId,
      from: ParticipantResponse | null,
      to: ParticipantResponse
    ) => <A extends { readonly revision: number }, E, R>(write: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
    readonly follow: (pollId: PollId, server: Stream.Stream<ResultsSnapshot>) => Stream.Stream<ResultsSnapshot>
  }
>()("results/ResultsWrites") {
  static readonly layer = Layer.effect(
    ResultsWrites,
    Effect.gen(function*() {
      const overlay = new ResultsOverlay()
      const changed = yield* PubSub.unbounded<PollId>()
      const changedUnsafe = (pollId: PollId) => {
        PubSub.publishUnsafe(changed, pollId)
      }
      return ResultsWrites.of({
        track: (pollId, from, to) => (write) =>
          Effect.suspend(() => {
            const id = overlay.issue(pollId, from, to)
            changedUnsafe(pollId)
            return write.pipe(
              Effect.onExit((exit) =>
                Effect.sync(() => {
                  if (Exit.isSuccess(exit)) overlay.confirm(id, exit.value.revision)
                  else overlay.drop(id)
                  changedUnsafe(pollId)
                })
              )
            )
          }),
        follow: (pollId, server) =>
          Stream.merge(
            server.pipe(Stream.tap((snapshot) => Effect.sync(() => overlay.received(snapshot)))),
            Stream.fromPubSub(changed).pipe(Stream.filter((changedId) => changedId === pollId))
          ).pipe(
            Stream.map(() => overlay.view(pollId)),
            Stream.filter(Predicate.isNotNull)
          )
      })
    })
  )
}
