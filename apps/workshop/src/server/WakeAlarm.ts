import { Clock, Duration, Effect, Option, Schema } from "effect"

/**
 * The Durable Object's single alarm, kept on the next thing the workflow
 * engine has due. Nothing in a Durable Object runs until a request or an
 * alarm arrives, so after an eviction this alarm is what wakes the object.
 * Waking it rebuilds the services, and the engine resumes what's due.
 *
 * Modelled on Effect's Cloudflare cluster runtime (`armAlarm`, `nextAlarmAt`
 * and `rearm` in `@effect/platform-cloudflare`): starting work only ever
 * moves the alarm earlier, and each alarm waits for what was due, then
 * re-arms from what's still pending. Pending work is read from the
 * `cluster_messages` table that `SqlMessageStorage` keeps in the object's
 * SQLite: the earliest `deliver_at`, plus a heartbeat while messages without
 * one are still unprocessed.
 */
export interface AlarmStorage {
  readonly getAlarm: () => Promise<number | null>
  readonly setAlarm: (scheduledTime: number) => Promise<void>
  readonly deleteAlarm: () => Promise<void>
  readonly sql: {
    readonly exec: (query: string) => { toArray(): Array<unknown> }
  }
}

// While messages are being handled, wake again this often in case the object
// is evicted before they finish.
const HEARTBEAT = Duration.seconds(5)
// How long an alarm waits for the engine to pick up what's due.
const WAIT_STEP = Duration.millis(250)
const WAIT_STEPS = 40

const Pending = Schema.Struct({
  due: Schema.NullOr(Schema.Finite),
  inflight: Schema.NullOr(Schema.Finite)
})

const decodePending = Schema.decodeUnknownOption(Pending)

const PENDING_SQL = "SELECT MIN(deliver_at) AS due, " +
  "SUM(CASE WHEN deliver_at IS NULL THEN 1 ELSE 0 END) AS inflight " +
  "FROM cluster_messages WHERE processed = 0"

const TABLE_SQL =
  "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'cluster_messages'"

export const make = (storage: AlarmStorage) => {
  // Before the engine has stored anything, its table doesn't exist yet.
  const pending = Effect.sync(() => {
    if (storage.sql.exec(TABLE_SQL).toArray().length === 0) {
      return { due: null, inflight: 0 }
    }
    const [row] = storage.sql.exec(PENDING_SQL).toArray()
    return Option.match(decodePending(row), {
      onNone: () => ({ due: null, inflight: 0 }),
      onSome: ({ due, inflight }) => ({ due, inflight: inflight ?? 0 })
    })
  })

  /** Moves the alarm to `at` unless it's already set earlier. */
  const armBy = (at: number) =>
    Effect.flatMap(
      Effect.promise(() => storage.getAlarm()),
      (current) =>
        current === null || current > at
          ? Effect.promise(() => storage.setAlarm(at))
          : Effect.void
    )

  /** Sets the alarm from what's pending, or deletes it when nothing is. */
  const rearm = Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    const { due, inflight } = yield* pending
    const candidates = [
      ...(due === null
        ? []
        : [Math.max(due, now + Duration.toMillis(WAIT_STEP))]),
      ...(inflight > 0 ? [now + Duration.toMillis(HEARTBEAT)] : [])
    ]
    if (candidates.length === 0) {
      return yield* Effect.promise(() => storage.deleteAlarm())
    }
    yield* Effect.promise(() => storage.setAlarm(Math.min(...candidates)))
  })

  /** The alarm handler: wait for what's due, then re-arm. */
  const onAlarm = Effect.gen(function*() {
    yield* Effect.log("WorkshopObject alarm: resuming due workflows")
    for (let step = 0; step < WAIT_STEPS; step++) {
      const now = yield* Clock.currentTimeMillis
      const { due } = yield* pending
      if (due === null || due > now) return
      yield* Effect.sleep(WAIT_STEP)
    }
  }).pipe(Effect.ensuring(rearm))

  return { armBy, rearm, onAlarm } as const
}
