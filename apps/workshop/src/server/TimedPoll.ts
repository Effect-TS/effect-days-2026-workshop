import { PollId, PollNotFound, ResultsSnapshot } from "@workshop/domain"
import { Layer, Schema } from "effect"
import { Workflow, type WorkflowEngine } from "effect/workflow"
import { ResultsDeliveryFailed, type ResultsSink } from "./ResultsSink.ts"
import type { WorkshopRoom } from "./WorkshopRoom.ts"

/**
 * The Timed Poll as a durable Workflow: activate the Poll, wait for the time
 * limit, close it, take the final results and deliver them. Two starts for
 * the same Poll hash to one execution id, so they share one run.
 */
export const TimedPoll = Workflow.make("TimedPoll", {
  payload: { pollId: PollId, duration: Schema.Duration },
  success: ResultsSnapshot,
  error: Schema.Union([PollNotFound, ResultsDeliveryFailed]),
  idempotencyKey: ({ pollId }) => String(pollId)
})

// TODO (Exercise 3, Step 1): replace this placeholder with
// `TimedPoll.toLayer(...)`, the workflow body. Wrap each WorkshopRoom call and
// the delivery in `Activity.make` (`ActivatePoll`, `ClosePoll`,
// `SnapshotResults`, `DeliverResults`), wait with `DurableClock.sleep` (name
// `TimeLimit`), and retry `DeliverResults` with `Activity.retry`.
export const layer: Layer.Layer<
  never,
  never,
  WorkflowEngine.WorkflowEngine | WorkshopRoom | ResultsSink
> = Layer.empty
