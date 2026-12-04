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
 * was stored, and its retry stores the same results again.
 */
export const make = Effect.gen(function*() {
  const lastDelivery = yield* Ref.make<number | undefined>(undefined)

  const receive = Effect.fn("DevWebhook.receive")(
    function*(snapshot: ResultsSnapshot) {
      const now = yield* Clock.currentTimeMillis
      const previous = yield* Ref.getAndSet(lastDelivery, now)
      const coldStart = previous === undefined ||
        now - previous > Duration.toMillis(COLD_AFTER)
      yield* Effect.annotateCurrentSpan({
        [Telemetry.Attr.pollId]: snapshot.pollId,
        [Telemetry.Attr.webhookColdStart]: coldStart
      })

      yield* Effect.log(`Webhook stored ${ResultsSink.describe(snapshot)}`)
      yield* Telemetry.count(Telemetry.webhookReceived)

      if (coldStart) {
        yield* Effect.sleep(COLD_START)
      }
    }
  )

  return { receive } as const
})
