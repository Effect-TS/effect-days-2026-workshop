import {
  PollId,
  PollNotFound,
  ResultsSnapshot,
  RunningTimer
} from "@workshop/domain"
import { Clock, Duration, Effect, Schedule, Schema } from "effect"
import { Activity, DurableClock, Workflow } from "effect/workflow"
import { ResultsDeliveryFailed, ResultsSink } from "./ResultsSink.ts"
import * as Telemetry from "./Telemetry.ts"
import { WorkshopRoom } from "./WorkshopRoom.ts"

/**
 * The Timed Poll as a durable Workflow: activate the Poll, wait for the time
 * limit, close it, take the final results and deliver them. The execution id
 * comes from the Poll and the time the timer started, so two starts of one
 * timer share one run, and a Poll can be timed again once its run is over.
 */
export const TimedPoll = Workflow.make("TimedPoll", {
  payload: {
    pollId: PollId,
    duration: Schema.Duration,
    /** Epoch milliseconds. */
    startedAt: Schema.Int
  },
  success: ResultsSnapshot,
  error: Schema.Union([PollNotFound, ResultsDeliveryFailed]),
  idempotencyKey: ({ pollId, startedAt }) => `${pollId}@${startedAt}`
})

/** When the run's Poll closes, in epoch milliseconds. */
export const closesAt = (
  input: { readonly duration: Duration.Duration; readonly startedAt: number }
): number => input.startedAt + Duration.toMillis(input.duration)

// The body runs again from the top when the run resumes after its durable
// sleep. Every step that touches the world is an Activity, so a replay reads
// its result from the journal instead of running it twice. That includes the
// metrics: `started` is counted inside ActivatePoll, and the per-attempt
// delivery metrics inside DeliverResults.
export const layer = TimedPoll.toLayer(Effect.fnUntraced(
  function*({ pollId, duration, startedAt }) {
    const room = yield* WorkshopRoom
    const sink = yield* ResultsSink
    const deadline = closesAt({ duration, startedAt })

    yield* Activity.make({
      name: "ActivatePoll",
      error: PollNotFound,
      // Participants see the deadline and count down to it.
      execute: Telemetry.count(Telemetry.timedPollsStarted).pipe(
        Effect.andThen(room.startTimer({
          pollId,
          timer: RunningTimer.make({
            closesAt: deadline,
            seconds: Math.round(Duration.toSeconds(duration))
          })
        })),
        Effect.asVoid
      )
    })

    yield* DurableClock.sleep({
      name: "TimeLimit",
      duration,
      inMemoryThreshold: 0
    })

    yield* Activity.make({
      name: "ClosePoll",
      error: PollNotFound,
      // Does nothing if a Facilitator has closed or restarted the Poll since.
      execute: room.closeTimedPoll({ pollId, closesAt: deadline })
    })

    const snapshot = yield* Activity.make({
      name: "SnapshotResults",
      success: ResultsSnapshot,
      error: PollNotFound,
      execute: room.getResults(pollId)
    })

    const countOutcome = (outcome: Telemetry.DeliveryOutcome) =>
      Telemetry.count(Telemetry.timedPollDeliveries, { outcome })

    // One attempt per run of the activity. Every attempt carries the same key,
    // so the receiver can drop a retry of a delivery it already stored.
    yield* Activity.make({
      name: "DeliverResults",
      error: ResultsDeliveryFailed,
      execute: Effect.gen(function*() {
        const idempotencyKey = yield* Activity.idempotencyKey("DeliverResults")
        yield* Effect.annotateCurrentSpan({ idempotencyKey })

        // The histogram sees every attempt, failed ones too.
        const startedAt = yield* Clock.currentTimeMillis
        yield* sink.deliver(snapshot, { idempotencyKey }).pipe(
          Effect.ensuring(
            Effect.flatMap(
              Clock.currentTimeMillis,
              (endedAt) =>
                Telemetry.record(
                  Telemetry.timedPollDeliveryDuration,
                  endedAt - startedAt
                )
            )
          )
        )

        const attempt = yield* Activity.CurrentAttempt
        yield* countOutcome(attempt === 1 ? "ok" : "retried")
      })
    }).pipe(
      Activity.retry({ schedule: Schedule.exponential("1 second"), times: 3 }),
      Effect.tapError(() => countOutcome("failed"))
    )

    yield* Telemetry.count(Telemetry.timedPollsClosed)
    return snapshot
  },
  Effect.tapError(() => Telemetry.count(Telemetry.timedPollsFailed))
))
