```yaml
clicks: 3
class: code
```

<div class="eyebrow">The swap</div>

# Something has to wake the object

<Rt04Wake :step="$clicks" />

<!--
- Slide 3 left the clock as a row in SQLite. This slide answers: who reads it?
- Top lane, no alarm: the run activates and waits on `TimeLimit`; the row is in storage
- [click] The eviction at 5 s cuts the process. The `TimeLimit` row stays in storage
  - A Durable Object runs no code until something calls it: a request or an alarm
  - So the due row just sits there. Measured: the Poll was still active at 47 s, and closed about a second after a request happened to arrive
- [click] Bottom lane: the same run, the same eviction at 5 s, but the object armed an alarm when the Timed Poll started (time limit plus 500 ms)
- [click] The alarm fires and wakes the object. The services rebuild and the engine reads `cluster_messages`
  - It finds the due `TimeLimit` row, replays `ActivatePoll` from the journal, then runs close, snapshot and deliver
  - Measured in the spike: alarm at 11.5 s on the script's clock, results stored at 11.7 s, no other request
- The point: on Durable Objects the alarm is the wake-up mechanism. It's the only way an idle object runs code on its own
  - The Exercise 4 starter ships it in `WakeAlarm.ts`, modelled on Effect's own Cloudflare cluster runtime
  - Starting a poll only moves the alarm earlier. When it fires, it waits until nothing in `cluster_messages` is due, then re-arms from what's left (a 5 s heartbeat while rows are in flight) or deletes itself
  - Measured with two overlapping polls and an eviction: both closed on time, then the alarm deleted itself
  - One setting matters too: `entityMessagePollInterval`, how often the engine checks storage. The default 10 s made a 10-second run take 22.2 s; `ClusterEngine.layer` sets 1 s
- If someone asks how this works outside Cloudflare: there's no alarm, and none is needed
  - A cluster runs as long-lived runner processes. Each runner polls message storage every `entityMessagePollInterval` for unprocessed messages on its shards whose `deliver_at` is due, so a due durable clock is picked up by a process that's already running
  - If a runner dies, its shard locks expire (`shardLockExpiration`, 35 s by default) and another runner takes over those shards and polls them
  - Storage plus an always-running poller does the waking. On Cloudflare nothing is always running, so the alarm stands in for the poller

→ So how do you check it worked? The same telemetry as Exercise 2.
-->
