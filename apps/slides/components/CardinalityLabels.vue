<script setup lang="ts">
// The side panel shared by both slide-10 options: metric labels (small closed sets)
// above, span attributes (any value) below. `idLabel` adds poll.id as a label, in red;
// `idMoved` takes it off the metric and onto the span, where it belongs.
defineProps<{ idLabel: boolean; idMoved: boolean; still?: boolean }>()

const labels = [
  { key: "outcome", values: "ok · retried · failed", count: "3" },
  { key: "role", values: "participant · poll · presentation", count: "3" },
  { key: "isolate", values: "one per Workers isolate", count: "few" }
] as const
</script>

<template>
  <div class="cl" :class="{ still }">
    <section class="cl-card">
      <header class="cl-head mono">
        <span>Metric labels</span>
        <span class="cl-rule">small, closed sets</span>
      </header>
      <div
        v-for="l in labels"
        :key="l.key"
        class="cl-row"
        :class="{ exception: l.key === 'isolate' }"
      >
        <span class="cl-key mono">{{ l.key }}</span>
        <span class="cl-values">{{ l.values }}</span>
        <b class="cl-count mono">{{ l.count }}</b>
      </div>
      <div class="cl-row bad" :class="{ shown: idLabel, moved: idMoved }">
        <span class="cl-key mono">poll.id</span>
        <span class="cl-values">{{
          idMoved ? "moved to the span ↓" : "1 · 2 · 3 · 4 · 5 · …"
        }}</span>
        <b class="cl-count mono">∞</b>
      </div>
    </section>

    <section class="cl-card">
      <header class="cl-head mono">
        <span>Span attributes</span>
        <span class="cl-rule">any value</span>
      </header>
      <div class="cl-span mono">
        <i class="cl-dot"></i> PollTimer.run
      </div>
      <div class="cl-row attr" :class="{ moved: idMoved }">
        <span class="cl-key mono">workshop.poll.id</span>
        <b class="cl-val mono">7</b>
      </div>
      <div class="cl-row attr">
        <span class="cl-key mono">workshop.poll.kind</span>
        <b class="cl-val mono">multipleChoice</b>
      </div>
    </section>
  </div>
</template>

<style scoped>
.cl {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.cl.still * {
  transition: none !important;
}
.cl-card {
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  overflow: hidden;
}
.cl-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding: 10px 18px;
  border-bottom: 1px solid var(--border);
  background: var(--card);
  font-size: 13px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--fg-2);
}
.cl-rule {
  font-size: 12px;
  letter-spacing: 0.02em;
  text-transform: none;
  color: var(--subtle);
}
.cl-row {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 12px;
  height: 44px;
  padding: 0 18px;
  border-top: 1px solid var(--border);
  font-size: 15px;
  overflow: hidden;
  transition: height 0.5s ease, opacity 0.5s ease, background 0.5s ease;
}
.cl-head + .cl-row,
.cl-span + .cl-row {
  border-top: 0;
}
.cl-key {
  font-size: 15px;
  color: var(--fg);
}
.cl-values {
  font-size: 14px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cl-count {
  min-width: 34px;
  text-align: right;
  font-size: 16px;
  color: var(--brand);
}
.cl-row.exception .cl-count {
  color: #fbbf24;
}
.cl-row.bad {
  height: 0;
  opacity: 0;
  border-top-width: 0;
  background: color-mix(in srgb, #f87171 10%, transparent);
}
.cl-row.bad.shown {
  height: 44px;
  opacity: 1;
  border-top-width: 1px;
}
.cl-row.bad .cl-key,
.cl-row.bad .cl-count {
  color: #f87171;
}
.cl-row.bad.moved {
  background: transparent;
}
.cl-row.bad.moved .cl-key,
.cl-row.bad.moved .cl-count {
  color: var(--subtle);
  text-decoration: line-through;
}
.cl-row.bad.moved .cl-values {
  color: var(--brand);
}
.cl-span {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 18px 4px;
  font-size: 14px;
  font-weight: 600;
  color: var(--fg-2);
}
.cl-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--brand);
}
.cl-row.attr {
  grid-template-columns: 1fr auto;
  border-top: 0;
  height: 38px;
}
.cl-row.attr .cl-key {
  color: var(--fg-2);
}
.cl-val {
  font-size: 14px;
  color: var(--fg);
}
.cl-row.attr.moved {
  background: color-mix(in srgb, var(--brand) 12%, transparent);
}
.cl-row.attr.moved .cl-key,
.cl-row.attr.moved .cl-val {
  color: var(--brand);
}
</style>
