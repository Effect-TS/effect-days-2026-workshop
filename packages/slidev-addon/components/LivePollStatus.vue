<script setup lang="ts">
import { computed } from "vue"
import { pollAtPosition } from "./deckPolls"
import { statusLabel } from "./deckResults"
import { pollStatuses, presentationId, presentations } from "./workshopDeck"

const props = defineProps<{
  /** 1-based, in the Presentation's Dashboard order. */
  poll: number | string
}>()

const status = computed(() => {
  if (presentations.value === null || presentationId.value === null) return null
  const lookup = pollAtPosition(
    presentations.value,
    presentationId.value,
    Number(props.poll)
  )
  return lookup._tag === "Found"
    ? (pollStatuses.value.get(lookup.pollId) ?? null)
    : null
})
</script>

<template>
  <span v-if="status !== null" class="live-poll-status" :class="status">
    <i />{{ statusLabel(status) }}
  </span>
</template>

<style scoped>
.live-poll-status {
  --lp-muted: var(--muted, #a1a1aa);
  --lp-subtle: var(--subtle, #71717a);
  --lp-border: var(--border, #27272a);
  --lp-brand: var(--brand, oklch(0.765 0.177 163.223));

  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 3px 10px;
  border: 1px solid var(--lp-border);
  border-radius: 6px;
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 13px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--lp-muted);
}

.live-poll-status > i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--lp-subtle);
}

.live-poll-status.active {
  border-color: color-mix(in srgb, var(--lp-brand) 35%, transparent);
  background: color-mix(in srgb, var(--lp-brand) 8%, transparent);
  color: var(--lp-brand);
}

.live-poll-status.active > i {
  background: var(--lp-brand);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--lp-brand) 25%, transparent);
}
</style>
