```yaml
clicks: 3
class: code
```

<div class="eyebrow">The API</div>

# Idempotency keys

<Dur08v2KeyDerivation :step="$clicks" />

<!--
- The journal stops a finished step from running twice, not an unfinished step from hitting an external API twice
  - In Exercise 2, attempt 1 reached `POST /api/dev/webhook`, which stored the results and waited `1.5 s` before replying, past `ResultsSink.layerWebHook`'s `1 s` timeout
  - Because `DeliverResults` never finished, the retry sent the request again. A workflow alone does not stop that
- Trace the delivery key back to the payload on the top two rows
  - Per run in `Workflow.make`: `payload` `{ pollId: 42 }` passes through `idempotencyKey` to `"42"`. The engine SHA-256 hashes the length-prefixed string `"9:TimedPoll:42"` and keeps the first 32 hex chars, giving `executionId` `d91da054…`, full value `d91da05408bc5bdf0316d36077ae4f67`
  - Per step in `Activity.idempotencyKey("DeliverResults")`: the engine SHA-256 hashes `"<executionId>-DeliverResults"` using the full 32-char `executionId` and keeps the first 32 hex chars, giving `458ea40d…`, full value `458ea40da8a3e3d8e62280192bedfc3a`
  - Both values are the real hashes for Poll 42. Neither depends on the process, clock, or attempt count
  - `DeliverResults` passes `{ idempotencyKey }` to `sink.deliver`, and `ResultsSink.layerWebHook` sends it as the `Idempotency-Key` HTTP header
- [click] Runs table appears with Row 1 for `attempt 1`: receiver shows `stored`, `response timed out`
  - The cold receiver stores the snapshot under `458ea40d…`, then sleeps `1.5 s`, past the sink's `1 s` timeout
- [click] Row 2 appears for `attempt 2`: same `executionId`, same `DeliverResults`, same `458ea40d…`, receiver shows `already have it`, `nothing stored`
  - `DevWebhook` finds `458ea40d…` in its stored keys, skips writing and counting `workshop.webhook.received`, and returns success
  - Gotcha: do not pass `includeAttempt: true` to `Activity.idempotencyKey`. That hashes `${executionId}-${attempt}-${name}`, giving every retry a fresh key and breaking dedup
- [click] Row 3 appears for `replay after eviction`, and all three `458ea40d…` cells turn green
  - Even on a fresh isolate after eviction, the workflow re-derives the same `executionId` and the same `458ea40d…` key from the payload, so the receiver still stores once
- Exactly-once delivery needs both sides: a stable key from the sender and dedup on the receiver
  - In Exercise 3, `apps/workshop/src/server/DevWebhook.ts` already dedupes on `Idempotency-Key` so you focus on workflow code
  - Likely question: "Does this make Slack or Discord webhooks exactly-once?" No. Slack and Discord webhooks do not dedupe on an idempotency header, so at-least-once is the honest guarantee there
  - Likely question: "What if one workflow makes two separate deliveries?" Give each Activity a distinct `name` so each step hashes to its own key

→ Notice the workflow never named its storage. That belongs to the engine.
-->
