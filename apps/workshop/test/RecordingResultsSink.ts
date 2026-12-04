import type { ResultsSnapshot } from "@workshop/domain"
import { Context, Effect, Layer, Ref } from "effect"
import {
  ResultsDeliveryFailed,
  ResultsSink
} from "../src/server/ResultsSink.ts"

/** Every snapshot the recording sink has accepted, in delivery order. */
export class DeliveredResults extends Context.Service<
  DeliveredResults,
  Ref.Ref<ReadonlyArray<ResultsSnapshot>>
>()("workshop/test/DeliveredResults") {
  static readonly layer = Layer.effect(
    DeliveredResults,
    Ref.make<ReadonlyArray<ResultsSnapshot>>([])
  )
}

/**
 * A ResultsSink for tests: it records each delivery in DeliveredResults, and
 * fails the first `failFirst` calls with ResultsDeliveryFailed.
 */
export const RecordingResultsSink = (
  options: { readonly failFirst: number } = { failFirst: 0 }
) =>
  Layer.effect(
    ResultsSink,
    Effect.gen(function*() {
      const delivered = yield* DeliveredResults
      const attempts = yield* Ref.make(0)
      const deliver = Effect.fn("RecordingResultsSink.deliver")(
        function*(snapshot: ResultsSnapshot) {
          const attempt = yield* Ref.getAndUpdate(attempts, (n) => n + 1)
          if (attempt < options.failFirst) {
            return yield* new ResultsDeliveryFailed({
              pollId: snapshot.pollId,
              cause: "the sink is offline"
            })
          }
          yield* Ref.update(delivered, (all) => [...all, snapshot])
        }
      )
      return ResultsSink.of({ deliver })
    })
  ).pipe(Layer.provideMerge(DeliveredResults.layer))
