import type { ResultsSnapshot } from "@workshop/domain"
import { Clock, Duration, Effect, Ref } from "effect"
import * as ResultsSink from "./ResultsSink.ts"
import * as Telemetry from "./Telemetry.ts"

/** After this long without a delivery, the receiver is cold again. */
export const COLD_AFTER = Duration.seconds(5)

/** How long a cold receiver takes to answer: longer than the sink's timeout. */
export const COLD_START = Duration.millis(1500)

/**
 * The webhook `ResultsSink.layerWebHook` posts to under `alchemy dev`: a
 * stand-in for a third-party service, flaky the way real ones are. It stores
 * each delivery as soon as it arrives, but when it has been idle it is slow to
 * answer, as a service that scales to zero is on a cold start. The sink's
 * attempt times out first, so the sender sees a failure for a delivery that
 * was stored, and its retry arrives with the same results.
 *
 * Like a real webhook API, it dedupes on the `Idempotency-Key` header: a
 * delivery whose key it has already stored is answered without storing again.
 * A delivery without the header is stored every time.
 */
export const make = Effect.gen(function*() {
  const lastDelivery = yield* Ref.make<number | undefined>(undefined)
  const storedKeys = yield* Ref.make<ReadonlySet<string>>(new Set())

  const receive = Effect.fn("DevWebhook.receive")(
    function*(snapshot: ResultsSnapshot, idempotencyKey: string | undefined) {
      const now = yield* Clock.currentTimeMillis
      const previous = yield* Ref.getAndSet(lastDelivery, now)
      const coldStart = previous === undefined ||
        now - previous > Duration.toMillis(COLD_AFTER)
      // False only for a key this receiver has already stored.
      const firstSeen = idempotencyKey === undefined ||
        (yield* Ref.modify(storedKeys, (keys) =>
          keys.has(idempotencyKey)
            ? [false, keys]
            : [true, new Set([...keys, idempotencyKey])]))
      yield* Effect.annotateCurrentSpan({
        [Telemetry.Attr.pollId]: snapshot.pollId,
        [Telemetry.Attr.webhookColdStart]: coldStart,
        ...(idempotencyKey === undefined ? {} : { idempotencyKey })
      })

      if (firstSeen) {
        yield* Effect.log(`Webhook stored ${ResultsSink.describe(snapshot)}`)
        yield* Telemetry.count(Telemetry.webhookReceived)
      } else {
        yield* Effect.log(
          `Webhook skipped Poll ${snapshot.pollId}: Idempotency-Key ${idempotencyKey} already stored`
        )
      }

      if (coldStart) {
        yield* Effect.sleep(COLD_START)
      }
    }
  )

  return { receive } as const
})
