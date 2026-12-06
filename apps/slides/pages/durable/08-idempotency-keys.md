```yaml
clicks: 3
class: code
```

<div class="eyebrow">The API</div>

# Idempotency keys

<Dur08v2KeyDerivation :step="$clicks" />

<!--
- The journal prevents a finished step from rerunning; an unfinished step can still hit the outside world twice
  - In Exercise 2, attempt 1 reached the receiver and timed out after 1 s, so `DeliverResults` never finished and the retry sent again
  - A workflow alone won't stop that
- Trace the key back to the payload on the top two rows
  - Per run: `Workflow.make` passes `payload` through `idempotencyKey` (`"42"`) and SHA-256 hashes `"9:TimedPoll:42"` (length-prefixed tag) to `executionId` `d91da054…`
  - Per step: `Activity.idempotencyKey("DeliverResults")` hashes `"<executionId>-DeliverResults"` to `458ea40d…`
  - Both keep the first 32 hex characters; these are the real values for Poll 42
  - Neither row uses the process, attempt count, or current time; send the key in `Idempotency-Key`
- [click] Attempt 1: receiver stores the results under `458ea40d…`, then its reply misses the 1-second timeout
- [click] Attempt 2: same inputs, same key `458ea40d…`
  - Receiver sees the stored key, returns success, and stores nothing
  - Do not pass `includeAttempt: true`: that hashes in the attempt number and breaks dedup
- [click] Replay after eviction: still `458ea40d…`
  - A new isolate re-derives the same `executionId` from the payload, so the receiver still stores once
- Exactly-once delivery needs both sides
  - Exercise 3's starter (`DevWebhook.ts`) already dedupes on `Idempotency-Key`
  - Services like Slack and Discord webhooks don't dedupe, so at-least-once is the honest guarantee there

→ Notice the workflow never named its storage. That belongs to the engine.
-->
