import type { ResultsSnapshot } from "@workshop/domain"
import { Context, Effect, Layer, Ref } from "effect"
import {
  type DeliverOptions,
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

/** One call to the recording sink, failed or accepted. */
export interface DeliveryAttempt {
  readonly idempotencyKey: string | undefined
}

/** Every call to the recording sink, failed ones too, in call order. */
export class DeliveryAttempts extends Context.Service<
  DeliveryAttempts,
  Ref.Ref<ReadonlyArray<DeliveryAttempt>>
>()("workshop/test/DeliveryAttempts") {
  static readonly layer = Layer.effect(
    DeliveryAttempts,
    Ref.make<ReadonlyArray<DeliveryAttempt>>([])
  )
}

/**
 * A ResultsSink for tests: it records each call's idempotency key in
 * DeliveryAttempts and each accepted delivery in DeliveredResults, and fails
 * the first `failFirst` calls with ResultsDeliveryFailed.
 */
export const RecordingResultsSink = (
  options: { readonly failFirst: number } = { failFirst: 0 }
) =>
  Layer.effect(
    ResultsSink,
    Effect.gen(function*() {
      const delivered = yield* DeliveredResults
      const attempts = yield* DeliveryAttempts
      const deliver = Effect.fn("RecordingResultsSink.deliver")(
        function*(
          snapshot: ResultsSnapshot,
          deliverOptions?: DeliverOptions
        ) {
          const earlier = yield* Ref.getAndUpdate(attempts, (all) => [
            ...all,
            { idempotencyKey: deliverOptions?.idempotencyKey }
          ])
          if (earlier.length < options.failFirst) {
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
  ).pipe(
    Layer.provideMerge(
      Layer.merge(DeliveredResults.layer, DeliveryAttempts.layer)
    )
  )
