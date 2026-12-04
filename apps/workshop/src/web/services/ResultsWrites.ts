import type { PollId, ResultsSnapshot } from "@workshop/domain"
import { Context, Effect, Exit, Filter, Layer, PubSub, Stream } from "effect"
import type { Revisioned } from "./LiveStream.ts"
import { type AnswerChange, ResultsOverlay } from "./ResultsOverlay.ts"

export class ResultsWrites extends Context.Service<
  ResultsWrites,
  {
    readonly track: (
      pollId: PollId,
      change: AnswerChange
    ) => <A extends Revisioned, E, R>(
      write: Effect.Effect<A, E, R>
    ) => Effect.Effect<A, E, R>
    readonly follow: (
      pollId: PollId,
      server: Stream.Stream<ResultsSnapshot>
    ) => Stream.Stream<ResultsSnapshot>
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
        track: (pollId, change) => (write) =>
          Effect.suspend(() => {
            const id = overlay.issue(pollId, change)
            changedUnsafe(pollId)

            return write.pipe(
              Effect.onExit((exit) =>
                Effect.sync(() => {
                  if (Exit.isSuccess(exit)) {
                    overlay.confirm(id, exit.value.revision)
                  } else {
                    overlay.drop(id)
                  }
                  changedUnsafe(pollId)
                })
              )
            )
          }),
        follow: (pollId, server) =>
          Stream.merge(
            server.pipe(Stream.tap((snapshot) =>
              Effect.sync(() => overlay.received(snapshot))
            )),
            Stream.fromPubSub(changed).pipe(Stream.filter((changedId) =>
              changedId === pollId
            )),
            // End with the server's stream, when the Poll is deleted.
            { haltStrategy: "left" }
          ).pipe(Stream.filterMap(Filter.fromPredicateOption(() =>
            overlay.view(pollId)
          )))
      })
    })
  )
}
