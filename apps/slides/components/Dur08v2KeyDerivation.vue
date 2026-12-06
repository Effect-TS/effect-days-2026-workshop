<script setup lang="ts">
// Where the delivery's Idempotency-Key comes from, traced back to the payload. Two rows:
// per run, Workflow.make turns the payload into the executionId (SHA-256 of
// "9:TimedPoll:" + the workflow's idempotencyKey, the pollId); per step,
// Activity.idempotencyKey("DeliverResults") hashes `${executionId}-DeliverResults`. Both
// keep the first 32 hex chars (internal/crypto.ts). The hex values are the real outputs
// for pollId 42. Steps 1 to 3 add a run of the delivery each: attempt 1, its retry, and a
// replay after eviction. Every row has the same inputs, so the same key, and the receiver
// stores only the first.
import { useSlideContext } from "@slidev/client"

defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const EXECUTION_ID = "d91da05408bc5bdf0316d36077ae4f67"
const KEY = "458ea40da8a3e3d8e62280192bedfc3a"
const short = (hex: string) => `${hex.slice(0, 8)}…`

// Two rows of boxes on four columns, joined by arrows drawn in one SVG.
const COLS = [
  { x: 0, w: 190 },
  { x: 230, w: 220 },
  { x: 490, w: 340 },
  { x: 870, w: 266 }
]
const BOX_H = 66
const ROW = [26, 152]
const mid = (row: 0 | 1) => ROW[row]! + BOX_H / 2
const PIPE_H = ROW[1]! + BOX_H
const right = (c: number) => COLS[c]!.x + COLS[c]!.w
const center = (c: number) => COLS[c]!.x + COLS[c]!.w / 2

// Arrows: along row 1, then from the executionId down into row 2's hash, then along row 2.
const box = (c: number, row: 0 | 1) => ({
  left: `${COLS[c]!.x}px`,
  top: `${ROW[row]}px`,
  width: `${COLS[c]!.w}px`,
  height: `${BOX_H}px`
})

const arrows = [
  `M ${right(0)} ${mid(0)} H ${COLS[1]!.x - 2}`,
  `M ${right(1)} ${mid(0)} H ${COLS[2]!.x - 2}`,
  `M ${right(2)} ${mid(0)} H ${COLS[3]!.x - 2}`,
  `M ${center(3)} ${ROW[0]! + BOX_H} V ${(ROW[0]! + BOX_H + ROW[1]!) / 2} H ${
    center(2)
  } V ${ROW[1]! - 2}`,
  `M ${right(1)} ${mid(1)} H ${COLS[2]!.x - 2}`,
  `M ${right(2)} ${mid(1)} H ${COLS[3]!.x - 2}`
]

const runs = [
  {
    at: 1,
    run: "attempt 1",
    receiver: "stored",
    note: "response timed out",
    first: true
  },
  {
    at: 2,
    run: "attempt 2",
    receiver: "already have it",
    note: "nothing stored"
  },
  {
    at: 3,
    run: "replay after eviction",
    receiver: "already have it",
    note: "nothing stored"
  }
]
</script>

<template>
  <div class="kd" :class="{ still: !live }">
    <div class="kd-pipe" :style="{ height: `${PIPE_H}px` }">
      <span class="kd-row-label" :style="{ top: '0px' }">
        per run · <code>Workflow.make</code>
      </span>
      <span class="kd-row-label" :style="{ top: `${ROW[1]! - 26}px` }">
        per step · <code>Activity.idempotencyKey("DeliverResults")</code>
      </span>

      <svg
        class="kd-arrows"
        :width="COLS[3]!.x + COLS[3]!.w"
        :height="PIPE_H"
        aria-hidden="true"
      >
        <defs>
          <marker
            id="kd-head"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="8"
            markerHeight="8"
            orient="auto"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" />
          </marker>
        </defs>
        <path
          v-for="(d, i) in arrows"
          :key="i"
          :d="d"
          marker-end="url(#kd-head)"
        />
      </svg>

      <!-- Row 1: per run -->
      <div class="kd-box" :style="box(0, 0)">
        <span class="kd-label">payload</span>
        <span class="kd-str">{ pollId: 42 }</span>
      </div>
      <div class="kd-box" :style="box(1, 0)">
        <span class="kd-label">idempotencyKey(payload)</span>
        <span class="kd-str">"42"</span>
      </div>
      <div class="kd-box kd-hash" :style="box(2, 0)">
        <span class="kd-label">SHA-256 · first 32 hex</span>
        <span class="kd-str">"9:TimedPoll:42"</span>
      </div>
      <div class="kd-box kd-mid" :style="box(3, 0)">
        <span class="kd-label">executionId</span>
        <span class="kd-hex">{{ short(EXECUTION_ID) }}</span>
      </div>

      <!-- Row 2: per step -->
      <div class="kd-box" :style="box(1, 1)">
        <span class="kd-label">name</span>
        <span class="kd-str">"DeliverResults"</span>
      </div>
      <div class="kd-box kd-hash" :style="box(2, 1)">
        <span class="kd-label">SHA-256 · first 32 hex</span>
        <span class="kd-str">"{{ short(EXECUTION_ID) }}-DeliverResults"</span>
      </div>
      <div class="kd-box kd-out" :style="box(3, 1)">
        <span class="kd-label">Idempotency-Key</span>
        <span class="kd-hex kd-key">{{ short(KEY) }}</span>
      </div>
    </div>

    <div class="kd-table" :class="{ shown: step >= 1 }">
      <div class="kd-row kd-thead">
        <span>run</span>
        <span>executionId</span>
        <span>name</span>
        <span>Idempotency-Key</span>
        <span>receiver</span>
      </div>
      <div
        v-for="r in runs"
        :key="r.run"
        class="kd-row"
        :class="{ shown: step >= r.at, same: step >= 3 }"
      >
        <span class="kd-run">{{ r.run }}</span>
        <span class="kd-hex">{{ short(EXECUTION_ID) }}</span>
        <span class="kd-str">DeliverResults</span>
        <span class="kd-hex kd-key">{{ short(KEY) }}</span>
        <span class="kd-recv" :class="{ first: r.first }">
          {{ r.receiver }}<em>{{ r.note }}</em>
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.kd {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin-top: 16px;
}
.kd.still * {
  transition: none !important;
}

/* The derivation */
.kd-pipe {
  position: relative;
}
.kd-row-label {
  position: absolute;
  left: 0;
  font-family: "JetBrains Mono", monospace;
  font-size: 12.5px;
  letter-spacing: 0.04em;
  color: var(--subtle);
}
.kd-row-label code {
  font-size: 12.5px !important;
  color: var(--muted) !important;
}
.kd-arrows {
  position: absolute;
  inset: 0;
  overflow: visible;
}
.kd-arrows path {
  fill: none;
  stroke: var(--border-strong);
  stroke-width: 1.5;
}
.kd-arrows marker path {
  fill: var(--border-strong);
  stroke: none;
}
.kd-box {
  position: absolute;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
  padding: 0 16px;
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  background: var(--card);
}
.kd-label {
  font-family: "JetBrains Mono", monospace;
  font-size: 12px;
  letter-spacing: 0.02em;
  color: var(--subtle);
}
.kd-hex,
.kd-str {
  font-family: "JetBrains Mono", monospace;
  font-size: 16px;
  color: var(--fg);
  white-space: nowrap;
}
.kd-hash {
  background: transparent;
  border-style: dashed;
}
.kd-mid {
  border-color: color-mix(in srgb, var(--fg) 25%, transparent);
}
.kd-out {
  border-color: color-mix(in srgb, var(--brand) 55%, transparent);
}
.kd-key {
  color: var(--brand);
}

/* The runs */
.kd-table {
  opacity: 0;
  transition: opacity 0.35s ease;
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
}
.kd-row {
  display: grid;
  grid-template-columns: 250px 170px 190px 200px 1fr;
  align-items: center;
  height: 50px;
  padding: 0 20px;
  border-top: 1px solid var(--border);
  opacity: 0;
  transform: translateY(6px);
  transition: opacity 0.35s ease, transform 0.35s ease;
}
.kd-table.shown,
.kd-row.shown,
.kd-thead {
  opacity: 1;
  transform: none;
}
.kd-thead {
  height: 40px;
  border-top: 0;
  background: var(--card);
  font-family: "JetBrains Mono", monospace;
  font-size: 12px;
  letter-spacing: 0.02em;
  color: var(--subtle);
}
.kd-run {
  font-size: 18px;
  color: var(--fg);
}
.kd-row .kd-hex,
.kd-row .kd-str {
  font-size: 15px;
  color: var(--muted);
}
.kd-row .kd-key {
  color: var(--fg-2);
  transition: color 0.35s ease;
}
.kd-row.same .kd-key {
  color: var(--brand);
}
.kd-recv {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 17px;
  color: var(--fg-2);
}
.kd-recv.first {
  color: var(--fg);
}
.kd-recv em {
  font-style: normal;
  font-size: 14px;
  color: var(--subtle);
}
</style>
