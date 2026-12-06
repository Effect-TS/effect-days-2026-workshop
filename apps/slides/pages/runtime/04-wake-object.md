```yaml
clicks: 3
class: code
```

<div class="eyebrow">The swap</div>

# Something has to wake the object

<Rt04Wake :step="$clicks" />

<!--
- The last slide left `TimeLimit` sitting as a row in SQLite. Now ask who reads it
  - Top lane is `No alarm`: the run activates, writes `TimeLimit · deliver_at 10 s` to storage, and waits
- [click] The red `evicted` line drops at `5 s` and `nothing runs` sweeps right past `10 s`
  - The `TimeLimit` row stays safe in storage, yet a Cloudflare Durable Object runs zero code until something calls it, either a request or an alarm
  - Measured in the spike without an alarm: a 10-second run evicted at 5 s was still `active` at 47 s, and closed about a second after an unrelated request happened to wake the object
- [click] Bottom lane `With an alarm` slides in with the same eviction at `5 s`
  - When `WorkshopObject.startTimedPoll` starts a Timed Poll, it arms the Durable Object's alarm for the time limit plus 500 ms, so `10.5 s` for a 10-second poll
- [click] The amber `alarm` pill pulses at `10.5 s`, and `replay`, `close`, `snapshot`, and `deliver` slide in one by one
  - The alarm wakes a fresh isolate, rebuilds the services, and `Sharding` reads `cluster_messages`
  - It picks up the due `TimeLimit` row, replays `ActivatePoll` from the journal, then runs `ClosePoll`, `SnapshotResults`, and `DeliverResults`
  - Measured in the spike: alarm fired at 11.5 s on the script's clock, results stored at 11.7 s, retry skipped at 13.8 s, with no other request
  - Note on visuals: the resumed blocks after `10.5 s` are not to scale
- On Durable Objects the alarm is the only way an idle object wakes itself up
  - This is the one item left from Lecture 4's hand-rolled checklist. Exercise 4 ships it already wired in `apps/workshop/src/server/WakeAlarm.ts` because it is platform plumbing rather than the lesson
  - Copies the pattern from Effect's `CloudflareCluster`: `armAlarm`, `nextAlarmAt`, and `rearm` in `@effect/platform-cloudflare`
  - One object shares one alarm across overlapping polls: `armBy` only moves the alarm earlier so a later poll never pushes an earlier one back
  - When the alarm fires, `onAlarm` logs `WorkshopObject alarm: resuming due workflows` and polls every 250 ms up to 10 s until no `cluster_messages` row is due
  - Then `rearm` schedules the earliest remaining `deliver_at`, uses a 5-second heartbeat while rows without a `deliver_at` are in flight, or calls `deleteAlarm()` when nothing remains
  - Measured with two overlapping polls and an eviction: Poll A for 20 s, Poll B started 2 s later for 8 s, evicted at 5 s, no outside requests. Poll B stored at 11.7 s, Poll A stored at 21.7 s, and the alarm deleted itself
  - One setting in `ClusterEngine.layer` matters too: `entityMessagePollInterval` controls how often `Sharding` polls storage for due messages. Its 10-second default stretched a 10-second run to 22.2 s in the spike; setting `"1 second"` brought it down to 12.5 s, inside `pnpm timed-poll`'s 5-second slack
- Likely question: "Do I need an alarm like this outside Cloudflare?"
  - No. Outside Cloudflare, Effect Cluster runs on long-lived runner processes
  - Each runner polls `MessageStorage` every `entityMessagePollInterval` for unprocessed messages on its shards whose `deliver_at` is due, so an already-running process picks up the durable clock
  - If a runner crashes, its shard locks expire after `shardLockExpiration`, 35 s by default, and another runner takes over those shards and polls them
  - Storage plus an always-on poller does the waking there. On Cloudflare nothing stays running while idle, so the alarm stands in for the poller

→ So how do you check it worked? Look at the same telemetry from Exercise 2.
-->
