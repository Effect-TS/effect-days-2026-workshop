<script setup lang="ts">
// Metric.summary in the style of InstrumentsPanel. A sliding one-minute window of
// recent delivery durations with p50/p95/p99 lines computed the way SummaryMetric
// does (sort the window, take samples[ceil(q * n) - 1]), and the lifetime
// count/min/max/sum under them. The definition comes in as a highlighted code block
// through the "code" slot, and under it the value Metric.value returns, whose quantile
// rows line up with the p50/p95/p99 readouts on the left. Click 1 runs the clock: a slow spell of the
// receiver pushes deliveries to the 1 s timeout, then ages out of the window.
// Click 2 shows two isolates: histogram buckets add up, summary quantiles don't.
// Print and export show the window with the slow spell inside it.
import { useSlideContext } from "@slidev/client"
import { computed, onBeforeUnmount, ref, watch } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

// Story time in seconds. A delivery every 1.5 s; between 80 s and 110 s the
// receiver is slow and about half the attempts hit the 1 s timeout (1004 ms).
const MAX_AGE = 60
const EVERY = 1.5
const START = 60
const END = 196
const STILL = 125
const TIMEOUT_MS = 1004
const QUANTILES = [
  { q: 0.5, label: "p50", color: "var(--brand)" },
  { q: 0.95, label: "p95", color: "#fbbf24" },
  { q: 0.99, label: "p99", color: "#f87171" }
] as const

const random = (() => {
  let seed = 7
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
})()
const observations = Array.from(
  { length: Math.floor(END / EVERY) + 1 },
  (_, i) => {
    const t = i * EVERY
    const r = random()
    const slow = t >= 80 && t < 110 && random() < 0.5
    const value = slow
      ? TIMEOUT_MS
      : r > 0.94
      ? Math.round(420 + random() * 260)
      : Math.round(30 + 220 * r * r)
    return { t, value }
  }
)

const time = ref(live ? START : props.step >= 1 ? STILL : START)
let timer: ReturnType<typeof setInterval> | undefined
const stop = () => {
  clearInterval(timer)
  timer = undefined
}
const run = () => {
  const origin = performance.now()
  timer = setInterval(() => {
    time.value = Math.min(
      END,
      START + ((performance.now() - origin) / 1000) * 12
    )
    if (time.value >= END) stop()
  }, 40)
}
watch(
  () => props.step,
  (step) => {
    if (!live) {
      time.value = step >= 1 ? STILL : START
      return
    }
    if (step === 0) {
      stop()
      time.value = START
    } else if (timer === undefined && time.value === START) {
      run()
    }
  },
  { immediate: true }
)
onBeforeUnmount(stop)

const seen = computed(() => observations.filter((o) => o.t <= time.value))
const inWindow = computed(() =>
  seen.value.filter((o) => time.value - o.t <= MAX_AGE)
)
const quantiles = computed(() => {
  const samples = inWindow.value.map((o) => o.value).sort((a, b) => a - b)
  return QUANTILES.map((q) => ({
    ...q,
    value: samples[Math.ceil(q.q * samples.length) - 1]
  }))
})
const lifetime = computed(() => {
  const values = seen.value.map((o) => o.value)
  return {
    count: values.length,
    min: Math.min(...values),
    max: Math.max(...values),
    sum: values.reduce((a, b) => a + b, 0)
  }
})

// Chart geometry: the window spans x 0..W, "now" at the right edge. Values use a
// square-root scale so the fast deliveries stay visible under the timeouts.
const W = 450
const H = 176
const SCALE_MAX = 1100
const y = (ms: number) => H - Math.sqrt(Math.min(ms, SCALE_MAX) / SCALE_MAX) * H
const bars = computed(() =>
  seen.value
    .map((o) => ({ ...o, age: time.value - o.t }))
    .filter((o) => o.age <= MAX_AGE + 8)
    .map((o) => {
      const gone = Math.max(0, o.age - MAX_AGE) / 8
      return {
        key: o.t,
        x: W - (o.age / MAX_AGE) * W - 3,
        top: y(o.value),
        slow: o.value >= TIMEOUT_MS,
        opacity: 1 - gone,
        drop: gone * 30
      }
    })
)

// Click 2: the same deliveries seen by two isolates.
const buckets = ["≤100", "≤250", "≤1k", ">1k"]
const isolateA = [12, 9, 3, 4]
const isolateB = [15, 6, 2, 0]
const fleet = isolateA.map((n, i) => n + isolateB[i])
const BUCKET_MAX = 27
</script>

<template>
  <div class="is" :class="{ still: !live }">
    <section class="is-card is-window">
      <header class="is-head">
        <code>Metric.summary</code>
        <span class="is-hint mono">quantiles: [0.5, 0.95, 0.99]</span>
      </header>
      <p class="is-q">What's p99 delivery time right now, on this isolate?</p>
      <div class="is-chart">
        <svg
          :width="W"
          :height="H + 22"
          :viewBox="`0 0 ${W} ${H + 22}`"
          aria-hidden="true"
        >
          <line class="is-axis" x1="0" :y1="H" :x2="W" :y2="H" />
          <g class="is-bars">
            <rect
              v-for="b in bars"
              :key="b.key"
              :x="b.x"
              :y="b.top + b.drop"
              width="6"
              :height="Math.max(H - b.top, 2)"
              rx="1.5"
              :class="{ slow: b.slow }"
              :opacity="b.opacity"
            />
          </g>
          <line
            v-for="q in quantiles"
            :key="q.label"
            class="is-qline"
            x1="0"
            :x2="W"
            :y1="y(q.value)"
            :y2="y(q.value)"
            :stroke="q.color"
          />
          <text class="is-tick" x="0" :y="H + 17">−60 s</text>
          <text class="is-tick" :x="W" :y="H + 17" text-anchor="end">now</text>
        </svg>
        <div class="is-legend">
          <span class="is-legend-note mono">last minute</span>
          <div v-for="q in quantiles" :key="q.label" class="is-legend-row">
            <span class="mono" :style="{ color: q.color }">{{ q.label }}</span>
            <b class="mono">{{ q.value }}</b>
            <span class="mono is-unit">ms</span>
          </div>
        </div>
      </div>
      <div class="is-lifetime mono">
        <span>since start</span>
        <span>count <b>{{ lifetime.count }}</b></span>
        <span>min <b>{{ lifetime.min }}</b></span>
        <span>max <b>{{ lifetime.max }}</b></span>
        <span>sum <b>{{ (lifetime.sum / 1000).toFixed(1) }} s</b></span>
      </div>
    </section>

    <div class="is-right">
      <div class="is-def"><slot name="code" /></div>
      <div class="is-value mono">
        <span class="c">// yield* Metric.value(summary)</span>
        <span>{ quantiles: [</span>
        <span
          v-for="q in quantiles"
          :key="q.label"
          class="is-value-row"
          :style="{ '--q': q.color }"
        >[{{ q.q }}, <b>{{ q.value }}</b>],</span>
        <span class="is-value-in">],</span>
        <span class="is-value-in"
        >count: {{ lifetime.count }}, max: {{ lifetime.max }}, … }</span>
      </div>
    </div>

    <section class="is-card is-merge" :class="{ hidden: step < 2 }">
      <header class="is-head">
        <code>Metric.histogram</code>
        <span class="is-hint mono">Metric.timer is one too</span>
      </header>
      <p class="is-q">
        How many deliveries took longer than the sink's timeout?
      </p>
      <div class="is-sum">
        <template
          v-for='(group, g) in [{ name: "isolate a", counts: isolateA }, {
            name: "isolate b",
            counts: isolateB
          }, { name: "all", counts: fleet }]'
          :key="group.name"
        >
          <span v-if="g > 0" class="is-op mono">{{ g === 1 ? "+" : "=" }}</span>
          <div class="is-mini">
            <div class="is-mini-bars">
              <div
                v-for="(n, i) in group.counts"
                :key="i"
                class="is-mini-bar"
                :class="{ late: i === buckets.length - 1 }"
                :style="{ height: `${(n / BUCKET_MAX) * 100}%` }"
              >
              </div>
            </div>
            <span class="mono">{{ group.name }}</span>
          </div>
        </template>
        <div class="is-verdict mono">
          <b class="late">{{ fleet[3] }}</b> late<br />counts add up
        </div>
      </div>
    </section>

    <section class="is-card is-merge" :class="{ hidden: step < 2 }">
      <header class="is-head">
        <code>Metric.summary</code>
        <span class="is-hint mono">per isolate</span>
      </header>
      <p class="is-q">And p99 across every isolate?</p>
      <div class="is-sum">
        <div class="is-p99 mono">
          <span>isolate a</span><b class="late">1004</b>
        </div>
        <span class="is-op mono">+</span>
        <div class="is-p99 mono">
          <span>isolate b</span><b>96</b>
        </div>
        <span class="is-op mono">=</span>
        <div class="is-p99 mono">
          <span>all</span><b class="is-unknown">?</b>
        </div>
        <div class="is-verdict mono">quantiles<br />don't add up</div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.is {
  display: grid;
  /* Where the first quantile row sits, from the top of the first row, on both
     sides, and each row's height. */
  --q-top: 196px;
  --q-row: 30px;
  grid-template-columns: 1.5fr 1fr;
  grid-template-rows: 340px 146px;
  gap: 14px;
  margin-top: 18px;
}
.is.still * {
  transition: none !important;
}
.is-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 14px 20px 12px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  transition: opacity 0.4s ease, transform 0.4s ease;
}
.is-card.hidden {
  opacity: 0;
  transform: translateY(8px);
}
.is-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}
.is-head code {
  padding: 0 !important;
  background: transparent !important;
  font-size: 17px !important;
  font-weight: 600;
  color: var(--brand) !important;
}
.is-hint {
  font-size: 12px;
  color: var(--subtle);
}
.frame .is-q {
  margin-top: 4px;
  font-size: 17px;
  line-height: 1.3;
  color: var(--fg-2);
}

/* Window chart */
.is-window {
  position: relative;
}
.is-chart {
  flex: 1;
  display: flex;
  align-items: flex-end;
  gap: 18px;
  margin-top: 8px;
}
.is-axis {
  stroke: var(--border-strong);
}
.is-bars rect {
  fill: color-mix(in srgb, var(--fg-2) 55%, transparent);
}
.is-bars rect.slow {
  fill: color-mix(in srgb, #f87171 70%, transparent);
}
.is-qline {
  stroke-width: 2;
  stroke-dasharray: 6 4;
  transition: all 0.35s ease;
}
.is-tick {
  font-family: "JetBrains Mono", monospace;
  font-size: 11px;
  fill: var(--subtle);
}
.is-legend {
  position: absolute;
  top: calc(var(--q-top) - 20px);
  right: 20px;
  display: flex;
  flex-direction: column;
}
.is-legend-row {
  display: grid;
  grid-template-columns: 34px 52px auto;
  align-items: center;
  height: var(--q-row);
}
.is-legend-row span {
  font-size: 14px;
  font-weight: 600;
}
.is-legend-row b {
  text-align: right;
  font-size: 20px;
  color: var(--fg);
}
.is-legend-row .is-unit {
  margin-left: 4px;
  font-size: 11px;
  font-weight: 400;
  color: var(--subtle);
}
.is-legend-note {
  height: 20px;
  font-size: 11px;
  color: var(--subtle);
}
.is-lifetime {
  display: flex;
  gap: 18px;
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--border);
  font-size: 12px;
  color: var(--subtle);
}
.is-lifetime b {
  font-weight: 600;
  color: var(--fg-2);
}

/* Definition and value */
.is-right {
  position: relative;
  min-width: 0;
}
.is-def {
  --slidev-code-font-size: 14px;
  --slidev-code-line-height: 1.3;
  --slidev-code-padding: 12px 18px;
}
/* Slidev's layout rules give code blocks a top margin; line it up with the card. */
.is-def :deep(.slidev-code-wrapper),
.is-def :deep(pre) {
  margin: 0 !important;
}
.is-value {
  position: absolute;
  left: 0;
  right: 0;
  /* Two lines above the first quantile row. */
  top: calc(var(--q-top) - 2 * 19px - 10px);
  bottom: 0;
  display: flex;
  flex-direction: column;
  padding: 10px 18px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card);
  font-size: 14px;
  color: var(--fg-2);
  white-space: pre;
}
.is-value > span {
  line-height: 19px;
}
.is-value > .is-value-in {
  padding-left: 2ch;
}
.is-value > .is-value-row {
  position: relative;
  padding-left: 4ch;
  display: flex;
  align-items: center;
  height: var(--q-row);
  line-height: 1;
}
.is-value-row b {
  font-weight: 700;
  color: var(--q);
}
/* A faint line back to the readout on the left that shows the same number. */
.is-value-row::before {
  content: "";
  position: absolute;
  top: 50%;
  right: calc(100% + 19px);
  width: 30px;
  border-top: 1px dashed color-mix(in srgb, var(--q) 85%, transparent);
}
.is-value .c {
  color: var(--subtle);
}

/* Two isolates */
.is-sum {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 14px;
}
.is-op {
  font-size: 20px;
  color: var(--subtle);
}
.is-mini {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.is-mini > span {
  font-size: 11px;
  color: var(--subtle);
}
.is-mini-bars {
  display: flex;
  align-items: flex-end;
  gap: 3px;
  height: 54px;
  padding: 0 2px;
  border-bottom: 1px solid var(--border-strong);
}
.is-mini-bar {
  width: 15px;
  border-radius: 2px 2px 0 0;
  background: var(--brand);
}
.is-mini-bar.late {
  background: #f87171;
}
.late {
  color: #f87171;
}
.is-verdict {
  margin-left: auto;
  text-align: right;
  font-size: 13px;
  line-height: 1.4;
  color: var(--muted);
}
.is-verdict b {
  font-size: 22px;
}
.is-p99 {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}
.is-p99 span {
  font-size: 11px;
  color: var(--subtle);
}
.is-p99 b {
  font-size: 24px;
  color: var(--fg);
}
.is-p99 b.late {
  color: #f87171;
}
.is-p99 b.is-unknown {
  color: var(--muted);
}
</style>
