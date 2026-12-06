<script setup lang="ts">
// Lecture 4, slide 4: the five Timed Poll steps beside a journal, one click per step of
// the replay. A cursor in the left gutter marks the step the function is on.
// 0: nothing has run, the journal is empty
// 1: run 1 activates and writes its row · 2: it starts the wait and writes the wake-up
// 3: eviction mid-wait: the fiber is gone, the journal stays
// 4: run 2 starts from the top: activate reads its row instead of running
// 5: the wait reads its wake-up time and sleeps only what's left
// 6: it wakes, and close, snapshot and deliver run one after another, writing rows
// 7: each row is named for what it is: an Activity, or the durable clock
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const LAST = 7
const s = computed(() => (live ? props.step : LAST))

type Kind = "idle" | "ran" | "waiting" | "replayed" | "evicted"
type Link = "none" | "write" | "read"

const steps = [
  { label: "activate", entry: "ActivatePoll", result: "ok", at: "14:00:00" },
  {
    label: "wait 10 s",
    entry: "TimeLimit",
    result: "wake at 14:00:10",
    at: "14:00:00"
  },
  { label: "close", entry: "ClosePoll", result: "ok", at: "14:00:10" },
  {
    label: "snapshot",
    entry: "SnapshotResults",
    result: "{ total: 23 }",
    at: "14:00:10"
  },
  { label: "deliver", entry: "DeliverResults", result: "ok", at: "14:00:11" }
] as const

// What the running function shows for each step at the current click. Run 2 starts
// with every step idle again: it is the same function, called from the top.
const status = (i: number): { kind: Kind; text: string } => {
  const n = s.value
  if (n === 1 && i === 0) return { kind: "ran", text: "ran · 18 ms" }
  if (n === 2) {
    if (i === 0) return { kind: "ran", text: "ran · 18 ms" }
    if (i === 1) return { kind: "waiting", text: "sleeping" }
  }
  if (n === 3 && i === 1) {
    return { kind: "evicted", text: "evicted at 14:00:05" }
  }
  if (n >= 4 && i === 0) {
    return { kind: "replayed", text: "from journal · 0 ms" }
  }
  if (n === 5 && i === 1) return { kind: "waiting", text: "5 s left" }
  if (n >= 6) {
    if (i === 1) return { kind: "replayed", text: "woke at 14:00:10" }
    return { kind: "ran", text: "ran" }
  }
  return { kind: "idle", text: "" }
}

// The step the function is on, for the cursor. On click 6 the cursor walks down
// close, snapshot and deliver on its own.
const cursor = computed(() => {
  const n = s.value
  if (n === 0 || n === 3) return -1
  if (n === 1 || n === 4) return 0
  if (n === 2 || n === 5) return 1
  return 4
})

const written = (i: number) => {
  const n = s.value
  if (i === 0) return n >= 1
  if (i === 1) return n >= 2
  return n >= 6
}

// Only the current click's arrows show, so the eye follows the replay.
const link = (i: number): Link => {
  const n = s.value
  if ((n === 1 && i === 0) || (n === 2 && i === 1)) return "write"
  if ((n === 4 && i === 0) || (n === 5 && i === 1)) return "read"
  if (n === 6 && i >= 2) return "write"
  return "none"
}

// Click 6 runs three steps in a row: each one waits for the one before it.
const delay = (i: number) =>
  live && s.value === 6 && i >= 2 ? `${(i - 2) * 0.7}s` : "0s"

const run = computed(() => {
  const n = s.value
  if (n === 0) return { text: "not started", kind: "idle" }
  if (n <= 2) return { text: "run 1", kind: "run" }
  if (n === 3) return { text: "evicted · fiber gone", kind: "crash" }
  return { text: "run 2 · replay from the top", kind: "replay" }
})
</script>

<template>
  <div class="dj" :class="{ still: !live, crashed: s === 2 }">
    <div class="dj-grid">
      <!-- headers -->
      <div></div>
      <div class="dj-head mono">
        <b>Workflow function</b>
        <span class="dj-run" :class="run.kind">{{ run.text }}</span>
      </div>
      <div></div>
      <div class="dj-head mono">
        <b>Journal</b>
        <span class="dj-store">in storage</span>
      </div>

      <div
        class="dj-cursor"
        :class="{ hidden: cursor < 0, walk: live && s === 6 }"
        :style="{
          transform: `translateY(${Math.max(cursor, 0) * 68}px)`
        }"
      >
        ▶
      </div>

      <template v-for="(row, i) in steps" :key="row.entry">
        <div></div>
        <div
          class="dj-step mono"
          :class="[status(i).kind, { gone: s === 3 && i !== 1 }]"
          :style="{ '--delay': delay(i) }"
        >
          <span class="dj-num">{{ i + 1 }}</span>
          <span class="dj-label">{{ row.label }}</span>
          <span class="dj-chip" :class="status(i).kind">{{
            status(i).text
          }}</span>
        </div>

        <div
          class="dj-link mono"
          :class="link(i)"
          :style="{ '--delay': delay(i) }"
        >
          <svg
            viewBox="0 0 100 20"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <line x1="6" y1="10" x2="94" y2="10" />
            <polyline v-if="link(i) === 'write'" points="86,3 94,10 86,17" />
            <polyline v-if="link(i) === 'read'" points="14,3 6,10 14,17" />
          </svg>
          <span>{{ link(i) === "read" ? "read" : "write" }}</span>
        </div>

        <div
          class="dj-entry mono"
          :class="{ filled: written(i) }"
          :style="{ '--delay': delay(i) }"
        >
          <span class="dj-name">{{ row.entry }}<span
              class="dj-kind"
              :class="{ shown: s >= 7, clock: row.entry === 'TimeLimit' }"
            >{{
              row.entry === "TimeLimit" ? "DurableClock" : "Activity"
            }}</span></span>
          <span class="dj-result">{{ row.result }}</span>
          <span class="dj-at">{{ row.at }}</span>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.dj {
  --row: 58px;
  --gap: 10px;
  --amber: #fbbf24;
  --red: #f87171;
}
.dj.still * {
  transition: none !important;
}
.dj-grid {
  position: relative;
  display: grid;
  grid-template-columns: 28px 412px 110px 1fr;
  grid-auto-rows: var(--row);
  row-gap: var(--gap);
  align-items: stretch;
}
.dj-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 40px;
  align-self: end;
  padding: 0 4px;
  font-size: 14px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--muted);
}
.dj-head b {
  font-weight: 600;
  color: var(--fg-2);
}
.dj-run,
.dj-store {
  padding: 2px 10px;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  font-size: 12px;
  letter-spacing: 0.04em;
  text-transform: none;
  transition: color 0.4s ease, border-color 0.4s ease, background 0.4s ease;
}
.dj-run.idle {
  color: var(--subtle);
}
.dj-run.run {
  color: var(--brand);
  border-color: color-mix(in srgb, var(--brand) 45%, transparent);
}
.dj-run.crash {
  color: #fff;
  background: #dc2626;
  border-color: #dc2626;
}
.dj-run.replay {
  color: var(--fg);
  border-color: var(--fg-2);
}

/* The cursor: the step the function is on. Rows are 58px plus a 10px gap. */
.dj-cursor {
  position: absolute;
  left: 0;
  top: 68px;
  width: 20px;
  height: var(--row);
  display: grid;
  place-items: center;
  font-size: 14px;
  color: var(--fg);
  transition: transform 0.5s cubic-bezier(0.65, 0, 0.35, 1), opacity 0.3s ease;
}
.dj-cursor.hidden {
  opacity: 0;
}
.dj-cursor.walk {
  animation: dj-walk 2.1s steps(1, end) both;
}
@keyframes dj-walk {
  0% {
    transform: translateY(136px);
  }
  33% {
    transform: translateY(204px);
  }
  66% {
    transform: translateY(272px);
  }
}

/* Left: the steps of the function. */
.dj-step {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 0 14px;
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  background: var(--card);
  font-size: 18px;
  color: var(--fg);
  transition: opacity 0.4s ease, border-color 0.4s ease var(--delay, 0s);
}
.dj-step.ran {
  border-color: color-mix(in srgb, var(--brand) 55%, transparent);
}
.dj-step.waiting {
  border-color: color-mix(in srgb, var(--amber) 55%, transparent);
}
.dj-step.replayed {
  color: var(--subtle);
  border-style: dashed;
}
.dj-step.evicted {
  border-color: var(--red);
  color: var(--muted);
}
.dj-step.gone {
  opacity: 0.35;
}
.dj-num {
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: var(--muted-surface);
  font-size: 13px;
  color: var(--muted);
}
.dj-label {
  flex: 1;
}
.dj-chip {
  padding: 2px 10px;
  border-radius: 6px;
  font-size: 13px;
  white-space: nowrap;
  transition: opacity 0.3s ease var(--delay, 0s);
}
.dj-chip.idle {
  opacity: 0;
}
.dj-chip.ran {
  color: #022c22;
  background: var(--brand);
  font-weight: 600;
}
.dj-chip.waiting {
  color: var(--amber);
  border: 1px solid color-mix(in srgb, var(--amber) 45%, transparent);
}
.dj-chip.evicted {
  color: #fff;
  background: #dc2626;
  font-weight: 600;
}
.dj-chip.replayed {
  color: var(--muted);
  border: 1px dashed var(--border-strong);
}

/* Middle: write and read arrows. */
.dj-link {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 0 8px;
  opacity: 0;
  transition: opacity 0.4s ease var(--delay, 0s);
}
.dj-link.write,
.dj-link.read {
  opacity: 1;
}
.dj-link svg {
  width: 100%;
  height: 16px;
  overflow: visible;
}
.dj-link line,
.dj-link polyline {
  fill: none;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
}
.dj-link.write line,
.dj-link.write polyline {
  stroke: var(--brand);
}
.dj-link.read line,
.dj-link.read polyline {
  stroke: var(--muted);
}
.dj-link.read line {
  stroke-dasharray: 5 5;
}
.dj-link span {
  font-size: 12px;
  color: var(--muted);
}
.dj-link.write span {
  color: var(--brand);
}

/* Right: the journal rows. */
.dj-entry {
  display: grid;
  grid-template-columns: 1.15fr 1fr auto;
  align-items: center;
  gap: 12px;
  padding: 0 16px;
  border: 1px dashed var(--border-strong);
  border-radius: 10px;
  font-size: 15px;
  transition:
    background 0.4s ease var(--delay, 0s),
    border-color 0.4s ease var(--delay, 0s);
}
.dj-entry > span {
  opacity: 0;
  transition: opacity 0.4s ease var(--delay, 0s);
}
.dj-entry.filled {
  border-style: solid;
  border-color: var(--border-strong);
  background: var(--card);
}
.dj-entry.filled > span {
  opacity: 1;
}
.dj-kind {
  margin-left: 10px;
  padding: 1px 8px;
  border: 1px solid color-mix(in srgb, var(--brand) 55%, transparent);
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--brand);
  opacity: 0;
  transition: opacity 0.4s ease;
}
.dj-kind.clock {
  border-color: color-mix(in srgb, var(--amber) 55%, transparent);
  color: var(--amber);
}
.dj-entry.filled > .dj-name > .dj-kind:not(.shown) {
  opacity: 0;
}
.dj-kind.shown {
  opacity: 1;
}
.dj-name {
  font-weight: 600;
  color: var(--fg);
}
.dj-result {
  color: var(--brand);
}
.dj-at {
  color: var(--subtle);
  font-size: 13px;
}
</style>
