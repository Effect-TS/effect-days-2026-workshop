import type { ParticipantId, PollId, PresentationId } from "@workshop/domain"
import {
  Context,
  Data,
  Effect,
  Layer,
  Option,
  type Scope,
  type Tracer
} from "effect"
import { SqlClient } from "effect/sql"

export interface PollRef {
  readonly pollId: PollId
  readonly presentationId: PresentationId
}

export type WorkshopChange = Data.TaggedEnum<{
  ActivePollChanged: { readonly polls: ReadonlyArray<PollRef> }
  ResponseChanged: {
    readonly poll: PollRef
    readonly participantId: ParticipantId
  }
  PollChanged: {
    readonly poll: PollRef
    readonly notifiesParticipants: boolean
  }
  PollDeleted: {
    readonly poll: PollRef
    readonly notifiesParticipants: boolean
  }
  JoinCodeChanged: {}
  PresentationDeleted: {
    readonly presentationId: PresentationId
    readonly pollIds: ReadonlyArray<PollId>
  }
}>
export const WorkshopChange = Data.taggedEnum<WorkshopChange>()

/**
 * Only `RoomChanges.transaction` provides it, so a change can only be
 * recorded inside a transaction.
 */
export class RoomTransaction extends Context.Service<
  RoomTransaction,
  {
    /** The Workshop revision for this transaction, bumped on first use. */
    readonly revision: Effect.Effect<number>
    /** Listeners run in this span, so they see the change's operation. */
    readonly maybeSpan: Option.Option<Tracer.AnySpan>
  }
>()("workshop/RoomTransaction") {}

export class RoomChanges extends Context.Service<
  RoomChanges,
  {
    /** Runs `effect` in one SQL transaction. An `SqlError` is a defect. */
    readonly transaction: <A, E, R>(
      effect: Effect.Effect<A, E, R>
    ) => Effect.Effect<A, E, Exclude<R, RoomTransaction>>
    /**
     * Bumps the Workshop revision (once per transaction) and the revision of
     * every Poll the change names, then tells the listeners once the
     * transaction commits. A rollback tells no one.
     */
    readonly record: (
      change: WorkshopChange
    ) => Effect.Effect<void, never, RoomTransaction>
    /**
     * The listener runs in the fiber that made the change, right after the
     * commit, so it sees that request's context (its span, its event).
     */
    readonly onChange: (
      listener: (change: WorkshopChange) => Effect.Effect<void>
    ) => Effect.Effect<void, never, Scope.Scope>
    readonly currentRevision: Effect.Effect<number>
    readonly pollRevision: (pollId: PollId) => Effect.Effect<number>
  }
>()("workshop/RoomChanges") {}

export const make = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
  const listeners = new Set<(change: WorkshopChange) => Effect.Effect<void>>()

  const nextRevision = sql<{ readonly revision: number }>`
    UPDATE workshop_revision SET revision = revision + 1 WHERE id = 1 RETURNING revision
  `.pipe(Effect.map(([row]) => row!.revision), Effect.orDie)

  const currentRevision = sql<{ readonly revision: number }>`
    SELECT revision FROM workshop_revision WHERE id = 1
  `.pipe(Effect.map(([row]) => row!.revision), Effect.orDie)

  const pollRevision = (pollId: PollId) =>
    sql<{ readonly revision: number }>`
      SELECT revision FROM polls WHERE id = ${pollId}
    `.pipe(Effect.map(([row]) => row?.revision ?? 0), Effect.orDie)

  const notify = (change: WorkshopChange) =>
    Effect.forEach(
      listeners,
      (listener) =>
        listener(change).pipe(
          Effect.catchCause((cause) =>
            Effect.logError("A Workshop change listener failed", cause)
          )
        ),
      { discard: true }
    )

  const transaction = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    Effect.all({
      revision: Effect.cached(nextRevision),
      // The span that asked for the transaction, not the transaction's own.
      maybeSpan: Effect.option(Effect.currentParentSpan)
    }).pipe(
      Effect.flatMap((open) =>
        sql.withTransaction(
          Effect.provideService(effect, RoomTransaction, open)
        )
      ),
      Effect.catchTag("SqlError", Effect.die)
    )

  const record = Effect.fnUntraced(function*(change: WorkshopChange) {
    const { revision: bump, maybeSpan } = yield* RoomTransaction
    const revision = yield* bump
    for (const pollId of stampedPolls(change)) {
      yield* sql`UPDATE polls SET revision = ${revision} WHERE id = ${pollId}`
        .pipe(Effect.orDie)
    }
    yield* sql.afterCommit(
      Option.match(maybeSpan, {
        onNone: () => notify(change),
        onSome: (span) => Effect.withParentSpan(notify(change), span)
      })
    )
  })

  const onChange = (
    listener: (change: WorkshopChange) => Effect.Effect<void>
  ) =>
    Effect.acquireRelease(
      Effect.sync(() => listeners.add(listener)),
      () => Effect.sync(() => listeners.delete(listener))
    ).pipe(Effect.asVoid)

  return RoomChanges.of({
    transaction,
    record,
    onChange,
    currentRevision,
    pollRevision
  })
})

export const RoomChangesLayer = Layer.effect(RoomChanges, make)

/** The Polls whose results a change alters; deleted Polls need no stamp. */
const stampedPolls = (change: WorkshopChange): ReadonlyArray<PollId> =>
  WorkshopChange.$match(change, {
    ActivePollChanged: ({ polls }) => polls.map((poll) => poll.pollId),
    ResponseChanged: ({ poll }) => [poll.pollId],
    PollChanged: ({ poll }) => [poll.pollId],
    PollDeleted: () => [],
    JoinCodeChanged: () => [],
    PresentationDeleted: () => []
  })
