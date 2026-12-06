```yaml
clicks: 4
class: code
```

<div class="eyebrow">The swap</div>

# Every step is a row in SQLite

<Rt03v2Query :step="$clicks" />

<!--
- The engine writes every finished step and the durable sleep as rows in `cluster_messages`
  - This terminal queries the Durable Object's own SQLite file under `apps/workshop/.alchemy/local/`, the same file that holds the `polls` table
  - The `where` clause filters for one `entity_id`, `d91da054…`, Poll 42's execution id from a real spike run
  - Path is shortened on screen. Locally it looks like `apps/workshop/.alchemy/local/workshop-worker-dev-<user>-<hash>-WorkshopObject/<hash>.sqlite`
  - `SqlMessageStorage` creates `cluster_messages`, `cluster_replies`, and `cluster_migrations` on first use, right beside `polls`, `responses`, and `effect_sql_migrations`
- [click] First two rows appear: `run` and `ActivatePoll` on `Workflow/TimedPoll`
  - `run` holds the serialized workflow payload: Poll 42 and `10000` ms
  - `ActivatePoll` is the first `activity` row, attempt 1, so replay knows activation already ran
- [click] Third row appears: `run` on `Workflow/-/DurableClock` with `deliver_at` boxed in green
  - `DurableClock.sleep` wrote a delayed message named `TimeLimit` whose `deliver_at` is the wake-up timestamp in milliseconds
  - The `deliver_at` number on screen is illustrative, not the spike's exact clock value
  - Point at that boxed timestamp: this row is what survives eviction, and something has to wake up to read it
- [click] Next three rows appear: `deferred` for `DurableClock/TimeLimit`, then `ClosePoll` and `SnapshotResults`
  - When `TimeLimit` fired, `Workflow/-/DurableClock` resolved `DurableClock/TimeLimit` with a `Success` exit, which resumed the workflow
  - Replay skipped `ActivatePoll`, then ran `ClosePoll` and `SnapshotResults` and journaled both
- [click] Final four rows appear: `DeliverResults` attempt 1, the two retry rows, and `DeliverResults` attempt 2
  - Attempt 1 timed out against the cold `DevWebhook`, then attempt 2 succeeded
  - `Activity.retry` wrote `Activity.retry/DeliverResults/1` to journal the retry timestamp so the backoff schedule stays deterministic on replay, then slept 1 second in `DurableClock/Activity.retry/DeliverResults/1`
  - Likely question: "Why is `deliver_at` `null` on the retry's `DurableClock` row?" `Activity.retry` calls `DurableClock.sleep` without `inMemoryThreshold: 0`. Because 1 second is below the 60-second `InMemoryThreshold` default, Effect runs it as a journaled in-memory `activity` instead of a delayed `Workflow/-/DurableClock` row
  - These are the journal rows from Lecture 4's "Write it down, then replay" slide, now real on disk
- Mention two things aloud that are not on screen
  - Ten rows in `cluster_messages` for one completed run. Serialized activity and workflow return values live in `cluster_replies`
  - Every message row also stores `trace_id` and `span_id`, which is how spans from a resumed isolate still join the original trace
  - Fast finishers can run this query against their own local SQLite file in the Exercise 4 bonus

→ The clock is a row on disk now. Something still has to wake the object to read it.
-->
