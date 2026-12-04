<script setup lang="ts">
// One counter as a backend charts it. Click 1 adds an `outcome` label and the line
// splits into three. Click 2 adds `poll.id`: every poll starts its own short-lived
// series until the chart is a solid block of colour. Click 3 moves poll.id onto the
// span and the chart is back to three lines.
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"
import CardinalityLabels from "./CardinalityLabels.vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const W = 640
const H = 350

// Deterministic noise, so the chart is the same on every render and in print.
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const walk = (
  seed: number,
  level: number,
  wiggle: number,
  from = 0,
  to = W
) => {
  const rnd = random(seed)
  const points: Array<string> = []
  for (let x = from; x <= to; x += 16) {
    const y = H * (1 - level) + (rnd() - 0.5) * wiggle
    points.push(`${x.toFixed(0)},${Math.max(4, Math.min(H - 4, y)).toFixed(1)}`)
  }
  return `M${points.join(" L")}`
}

const total = walk(1, 0.72, 34)
const outcomes = [
  { name: "ok", color: "var(--brand)", d: walk(2, 0.6, 30) },
  { name: "retried", color: "#fbbf24", d: walk(3, 0.3, 26) },
  { name: "failed", color: "#f87171", d: walk(4, 0.1, 14) }
]

// One series per poll: each starts when its poll runs and stops when it ends.
const hues = [
  "#34d399",
  "#60a5fa",
  "#f472b6",
  "#fbbf24",
  "#a78bfa",
  "#f87171",
  "#22d3ee"
]
const polls = Array.from({ length: 240 }, (_, i) => {
  const rnd = random(100 + i)
  const from = Math.floor(rnd() * (W - 120) / 16) * 16
  const len = 96 + Math.floor(rnd() * 14) * 16
  return {
    d: walk(200 + i, 0.04 + rnd() * 0.92, 40, from, Math.min(W, from + len)),
    color: hues[i % hues.length],
    delay: `${(i * 7) / 1000}s`
  }
})

const series = computed(() =>
  props.step === 0
    ? "1"
    : props.step === 2
    ? "3 × every poll"
    : "3"
)
</script>

<template>
  <div class="cs" :class="{ still: !live }">
    <section class="cs-card">
      <header class="cs-head">
        <div class="cs-query mono">
          <span class="cs-metric">deliveries</span>
          <span class="cs-brace">{</span>
          <span class="cs-chip" :class="{ shown: step >= 1 }">outcome</span>
          <span class="cs-chip bad" :class="{ shown: step === 2 }"
          >poll.id</span>
          <span class="cs-brace">}</span>
        </div>
        <div class="cs-count mono" :class="{ bad: step === 2 }">
          <b>{{ series }}</b> series
        </div>
      </header>

      <svg class="cs-chart" :viewBox="`0 0 ${W} ${H}`" :width="W" :height="H">
        <line
          v-for="i in 4"
          :key="i"
          class="cs-grid"
          x1="0"
          :x2="W"
          :y1="(H / 4) * i - 0.5"
          :y2="(H / 4) * i - 0.5"
        />
        <g class="cs-polls" :class="{ shown: step === 2 }">
          <path
            v-for="(p, i) in polls"
            :key="i"
            :d="p.d"
            :stroke="p.color"
            pathLength="1"
            :style="{ transitionDelay: step === 2 ? p.delay : '0s' }"
          />
        </g>
        <path
          class="cs-line"
          :class="{ shown: step === 0 }"
          :d="total"
          stroke="var(--fg-2)"
          pathLength="1"
        />
        <path
          v-for="o in outcomes"
          :key="o.name"
          class="cs-line"
          :class="{ shown: step === 1 || step === 3 }"
          :d="o.d"
          :stroke="o.color"
          pathLength="1"
        />
      </svg>

      <footer class="cs-legend mono">
        <span class="cs-key" :class="{ shown: step === 0 }">
          <i style="background: var(--fg-2)"></i>all deliveries
        </span>
        <span
          v-for="o in outcomes"
          :key="o.name"
          class="cs-key"
          :class="{ shown: step === 1 || step === 3 }"
        >
          <i :style="{ background: o.color }"></i>{{ o.name }}
        </span>
        <span class="cs-key bad" :class="{ shown: step === 2 }">
          a new series for every poll, forever
        </span>
      </footer>
    </section>

    <CardinalityLabels
      class="cs-side"
      :id-label="step >= 2"
      :id-moved="step >= 3"
      :still="!live"
    />
  </div>
</template>

<style scoped>
.cs {
  display: grid;
  grid-template-columns: 680px 1fr;
  gap: 24px;
  align-items: start;
}
.cs.still * {
  transition: none !important;
}
.cs-card {
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  overflow: hidden;
}
.cs-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  border-bottom: 1px solid var(--border);
  background: var(--card);
}
.cs-query {
  display: flex;
  align-items: center;
  font-size: 17px;
}
.cs-metric {
  font-weight: 600;
  color: var(--fg);
}
.cs-brace {
  margin-left: 6px;
  color: var(--subtle);
}
.cs-chip {
  max-width: 0;
  padding: 2px 0;
  overflow: hidden;
  white-space: nowrap;
  font-size: 14px;
  color: var(--brand);
  border: 1px solid transparent;
  border-radius: 6px;
  opacity: 0;
  transition: max-width 0.5s ease, padding 0.5s ease, opacity 0.5s ease;
}
.cs-chip.shown {
  margin-left: 6px;
  max-width: 120px;
  padding: 2px 9px;
  opacity: 1;
  border-color: color-mix(in srgb, var(--brand) 40%, transparent);
  background: color-mix(in srgb, var(--brand) 8%, transparent);
}
.cs-chip.bad.shown {
  color: #f87171;
  border-color: color-mix(in srgb, #f87171 45%, transparent);
  background: color-mix(in srgb, #f87171 10%, transparent);
}
.cs-count {
  font-size: 14px;
  color: var(--muted);
}
.cs-count b {
  font-size: 20px;
  color: var(--brand);
  transition: color 0.4s ease;
}
.cs-count.bad b {
  color: #f87171;
}
.cs-chart {
  display: block;
  margin: 18px 20px 6px;
  overflow: visible;
}
.cs-grid {
  stroke: var(--border);
  stroke-dasharray: 3 5;
}
.cs-line,
.cs-polls path {
  fill: none;
  stroke-linejoin: round;
  stroke-linecap: round;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
}
.cs-line {
  stroke-width: 3;
  opacity: 0;
  transition: stroke-dashoffset 0.9s ease, opacity 0.4s ease;
}
.cs-line.shown {
  stroke-dashoffset: 0;
  opacity: 1;
}
.cs-polls path {
  stroke-width: 2.5;
  opacity: 0.85;
  transition: stroke-dashoffset 0.5s ease;
}
.cs-polls.shown path {
  stroke-dashoffset: 0;
}
.cs-legend {
  position: relative;
  height: 44px;
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 0 20px;
  border-top: 1px solid var(--border);
  font-size: 14px;
  color: var(--muted);
}
.cs-key {
  display: none;
  align-items: center;
  gap: 8px;
}
.cs-key.shown {
  display: inline-flex;
}
.cs-key i {
  width: 14px;
  height: 3px;
  border-radius: 2px;
}
.cs-key.bad {
  color: #f87171;
}
</style>
