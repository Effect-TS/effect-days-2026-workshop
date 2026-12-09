import type { PollId } from "@workshop/domain"
import { Duration, Effect, Option } from "effect"
import { TimedPoll } from "../src/server/TimedPoll.ts"

// TimedPoll.execute hashes its execution id with WebCrypto, a real promise
// TestClock can't drive. Wait until the run has suspended on its durable
// sleep before moving the clock, or the clock jumps before the sleep starts.
// `startedAt` defaults to 0, where the TestClock starts.
export const suspended = Effect.fnUntraced(function*(input: {
  readonly pollId: PollId
  readonly duration: Duration.Input
  readonly startedAt?: number
}) {
  const executionId = yield* TimedPoll.executionId({
    pollId: input.pollId,
    duration: Duration.fromInputUnsafe(input.duration),
    startedAt: input.startedAt ?? 0
  })
  while (true) {
    const result = yield* TimedPoll.poll(executionId)
    if (Option.isSome(result) && result.value._tag === "Suspended") return
    yield* Effect.yieldNow
  }
})
