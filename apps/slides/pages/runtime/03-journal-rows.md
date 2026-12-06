```yaml
clicks: 4
class: code
```

<div class="eyebrow">The swap</div>

# Every step is a row in SQLite

<Rt03v2Query :step="$clicks" />

<!--
- The engine writes each finished step, and the durable sleep, as a row in `cluster_messages`
  - This is the object's own SQLite file under `apps/workshop/.alchemy/local/`, the same file that holds `polls`
  - The query asks for every message for one execution id: `d91da054…`, Poll 42
  - Path shortened on the slide. The real one is `workshop-worker-dev-<user>-<hash>-WorkshopObject/<hash>.sqlite`
- [click] The `run` row holds the payload: Poll 42, 10 seconds
  - Then `ActivatePoll`, the first activity, attempt 1
- [click] The durable sleep is a `run` to entity type `Workflow/-/DurableClock`, named `TimeLimit`
  - Its `deliver_at` is the wake-up time. This is the stored row that something has to wake
  - The `deliver_at` value here is illustrative, not the spike's exact timestamp
- [click] The clock fired: a `deferred` row, `DurableClock/TimeLimit`, with a `Success` exit
  - Then `ClosePoll` and `SnapshotResults`
- [click] `DeliverResults` attempt 1 failed
  - The retry's backoff is its own durable sleep: `Activity.retry/DeliverResults/1`
  - Attempt 2 succeeded
  - These are the journal rows from Lecture 4 slide 4, now real
- Say out loud, not on the slide: ten rows for one run
  - Results go in `cluster_replies`
  - Every message row also stores `trace_id` and `span_id`, which is how the receiver's spans still join the run's trace
  - `SqlMessageStorage` creates `cluster_messages`, `cluster_replies` and `cluster_migrations` on first use, next to `polls`, `responses` and `effect_sql_migrations`

→ The clock is a row now. Something has to wake the object.
-->
