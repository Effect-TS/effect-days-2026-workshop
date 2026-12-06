<script setup lang="ts">
// Lecture 4, slide 1, option 3: one Timed Poll per failure, drawn as the same five
// steps on a horizontal timeline. The evicted run stops in the middle of the wait.
// The duplicate run reaches deliver, and the delivery forks into two attempts that
// both reach the receiver, so it stores the results twice.
// step 0: the two runs, nothing run yet · 1: the evicted run · 2: the duplicate
import { useSlideContext } from "@slidev/client"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

// Track coordinates, in px of a 1092-wide viewBox (drawn 1:1).
const H = 130
const MID = 65
const PILL = 40
const WAIT = { x: 122, w: 270 }
const EVICT = 262
const RECEIVER = { x: 916, w: 176 }

const colors = {
  room: "#60a5fa",
  wait: "#fbbf24",
  sink: "#f472b6",
  danger: "#f87171"
} as const

type Step = {
  name: string
  x: number
  w: number
  color: string
}

const steps: ReadonlyArray<Step> = [
  { name: "activate", x: 0, w: 110, color: colors.room },
  { name: "close", x: 404, w: 90, color: colors.room },
  { name: "snapshot", x: 506, w: 100, color: colors.room },
  { name: "deliver", x: 618, w: 100, color: colors.sink }
]

// Lane B's reveal order, as transition delays in seconds.
const delayB: Record<string, number> = {
  activate: 0,
  close: 0.75,
  snapshot: 0.95,
  deliver: 1.15
}

const DELIVER_END = 718
const FORK = 744
const attempts = [
  { y: 30, label: "attempt 1 · timed out", ly: 18, delay: 1.4 },
  { y: 100, label: "attempt 2 · retry", ly: 124, delay: 1.9 }
]
const curve = (y: number) =>
  `M ${DELIVER_END} ${MID} H ${FORK} C ${FORK + 70} ${MID}, ${
    RECEIVER.x - 90
  } ${y}, ${RECEIVER.x - 6} ${y}`
</script>

<template>
  <div class="dt" :class="{ still: !live }">
    <svg width="0" height="0" class="dt-defs" aria-hidden="true">
      <defs>
        <pattern
          id="dur01v3-hatch"
          width="10"
          height="10"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="10" height="10" fill="#fbbf2414" />
          <rect width="4" height="10" fill="#fbbf2440" />
        </pattern>
        <marker
          id="dur01v3-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" :fill="colors.sink" />
        </marker>
      </defs>
    </svg>

    <!-- Run A: evicted in the middle of the wait. -->
    <section class="dt-run" :class="{ ran: step >= 1 }">
      <header class="dt-head">
        <div class="dt-name">
          <b>The vanished run</b>
          <code>pnpm timed-poll --evict</code>
        </div>
        <div class="dt-metric danger mono">
          started <b>12</b> &gt; closed <b>11</b> + failed <b>0</b>
        </div>
      </header>
      <svg class="dt-track" :viewBox="`0 0 1092 ${H}`">
        <g class="dt-axis">
          <line x1="0" :y1="MID" :x2="DELIVER_END" :y2="MID" />
        </g>

        <g
          v-for="s in steps"
          :key="s.name"
          class="dt-step"
          :class="{ done: s.name === 'activate', after: s.name !== 'activate' }"
          :style="{ '--c': s.color, '--d': '0s' }"
        >
          <rect
            :x="s.x + 1"
            :y="MID - PILL / 2"
            :width="s.w - 2"
            :height="PILL"
            rx="8"
          />
          <text :x="s.x + s.w / 2" :y="MID + 5">{{ s.name }}</text>
        </g>

        <g class="dt-wait">
          <rect
            class="dt-wait-ghost"
            :x="WAIT.x + 1"
            :y="MID - PILL / 2"
            :width="WAIT.w - 2"
            :height="PILL"
            rx="8"
          />
          <rect
            class="dt-wait-fill"
            :x="WAIT.x + 1"
            :y="MID - PILL / 2"
            :width="EVICT - WAIT.x - 1"
            :height="PILL"
            rx="8"
            style="--d: 0.3s"
          />
          <text :x="WAIT.x + 14" :y="MID + 5">wait · 10 s</text>
        </g>

        <g class="dt-ghost-receiver">
          <rect
            :x="RECEIVER.x"
            y="4"
            :width="RECEIVER.w"
            :height="H - 8"
            rx="10"
          />
          <text :x="RECEIVER.x + RECEIVER.w / 2" :y="MID + 5">receiver</text>
        </g>

        <g class="dt-evict">
          <line :x1="EVICT" :y1="MID - 34" :x2="EVICT" :y2="MID + 34" />
          <text :x="EVICT + 10" :y="MID - 26">evicted</text>
        </g>
      </svg>
    </section>

    <!-- Run B: reaches deliver, and the delivery reaches the receiver twice. -->
    <section class="dt-run" :class="{ ran: step >= 2 }">
      <header class="dt-head">
        <div class="dt-name">
          <b>The double delivery</b>
          <code>pnpm timed-poll</code>
        </div>
        <div class="dt-metric danger mono">
          received <b>22</b> = 2 × closed <b>11</b>
        </div>
      </header>
      <svg class="dt-track" :viewBox="`0 0 1092 ${H}`">
        <g class="dt-axis">
          <line x1="0" :y1="MID" :x2="DELIVER_END" :y2="MID" />
        </g>

        <g
          v-for="s in steps"
          :key="s.name"
          class="dt-step done"
          :style="{ '--c': s.color, '--d': `${delayB[s.name]}s` }"
        >
          <rect
            :x="s.x + 1"
            :y="MID - PILL / 2"
            :width="s.w - 2"
            :height="PILL"
            rx="8"
          />
          <text :x="s.x + s.w / 2" :y="MID + 5">{{ s.name }}</text>
        </g>

        <g class="dt-wait full">
          <rect
            class="dt-wait-ghost"
            :x="WAIT.x + 1"
            :y="MID - PILL / 2"
            :width="WAIT.w - 2"
            :height="PILL"
            rx="8"
          />
          <rect
            class="dt-wait-fill"
            :x="WAIT.x + 1"
            :y="MID - PILL / 2"
            :width="WAIT.w - 2"
            :height="PILL"
            rx="8"
            style="--d: 0.15s"
          />
          <text :x="WAIT.x + 14" :y="MID + 5">wait · 10 s</text>
        </g>

        <g
          v-for="a in attempts"
          :key="a.y"
          class="dt-attempt"
          :style="{ '--d': `${a.delay}s` }"
        >
          <path :d="curve(a.y)" marker-end="url(#dur01v3-arrow)" />
          <text :x="FORK - 4" :y="a.ly">{{ a.label }}</text>
        </g>

        <g class="dt-receiver">
          <rect
            class="dt-receiver-box"
            :x="RECEIVER.x"
            y="4"
            :width="RECEIVER.w"
            :height="H - 8"
            rx="10"
          />
          <text
            class="dt-receiver-name"
            :x="RECEIVER.x + RECEIVER.w / 2"
            :y="MID + 5"
          >
            receiver
          </text>
          <g
            v-for="(a, i) in attempts"
            :key="a.y"
            class="dt-stored"
            :style="{ '--d': `${a.delay + 0.35}s` }"
          >
            <rect
              :x="RECEIVER.x + 10"
              :y="a.y - 15"
              :width="RECEIVER.w - 20"
              height="30"
              rx="6"
            />
            <text :x="RECEIVER.x + RECEIVER.w / 2" :y="a.y + 5">
              {{ i === 0 ? "stored" : "stored again" }}
            </text>
          </g>
        </g>
      </svg>
    </section>
  </div>
</template>

<style scoped>
.dt {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.dt-defs {
  position: absolute;
}
.dt.still * {
  transition: none !important;
  transition-delay: 0s !important;
}

.dt-run {
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  overflow: hidden;
}
.dt-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 56px;
  padding: 0 20px;
  border-bottom: 1px solid var(--border);
  background: var(--card);
}
.dt-name {
  display: flex;
  align-items: baseline;
  gap: 16px;
}
.dt-name b {
  font-size: 20px;
  font-weight: 600;
  color: var(--fg);
}
.dt-name code {
  font-size: 15px;
  color: var(--muted);
}
.dt-metric {
  padding: 4px 12px;
  font-size: 15px;
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  color: var(--fg-2);
  opacity: 0;
  transform: translateY(4px);
  transition: opacity 0.4s ease, transform 0.4s ease;
}
.dt-metric b {
  color: var(--fg);
}
.dt-metric.danger {
  border-color: color-mix(in srgb, #f87171 60%, transparent);
  background: color-mix(in srgb, #f87171 10%, transparent);
}
.dt-run.ran .dt-metric {
  opacity: 1;
  transform: none;
  transition-delay: 1.6s;
}
.dt-run:last-child.ran .dt-metric {
  transition-delay: 2.5s;
}

.dt-track {
  display: block;
  width: calc(100% - 40px);
  height: auto;
  margin: 18px 20px;
  overflow: visible;
}
.dt-track text {
  font-family: "JetBrains Mono", monospace;
  font-size: 15px;
}
.dt-axis line {
  stroke: var(--border-strong);
  stroke-width: 1.5;
  stroke-dasharray: 4 5;
}

/* Steps start as outlines: the plan, not yet run. */
.dt-step rect {
  fill: var(--bg);
  stroke: var(--border-strong);
  stroke-width: 1.5;
  stroke-dasharray: 5 4;
  transition: fill 0.45s ease, stroke 0.45s ease;
  transition-delay: var(--d);
}
.dt-step text {
  text-anchor: middle;
  fill: var(--subtle);
  transition: fill 0.45s ease, opacity 0.45s ease;
  transition-delay: var(--d);
}
.ran .dt-step.done rect {
  fill: var(--c);
  stroke: var(--c);
  stroke-dasharray: none;
}
.ran .dt-step.done text {
  fill: #0b0b0c;
  font-weight: 700;
}
/* The evicted run's later steps never happen: outline and name fade, the fill stays
   opaque so the axis doesn't show through. */
.dt-step.after rect,
.dt-step.after text {
  transition-delay: 1.2s;
}
.ran .dt-step.after rect {
  stroke: color-mix(in srgb, var(--border-strong) 45%, transparent);
}
.ran .dt-step.after text {
  fill: color-mix(in srgb, var(--subtle) 45%, transparent);
}
.dt-ghost-receiver rect {
  fill: var(--bg);
  stroke: var(--border-strong);
  stroke-width: 1.5;
  stroke-dasharray: 5 4;
  transition: stroke 0.6s ease 1.2s;
}
.dt-ghost-receiver text {
  text-anchor: middle;
  font-size: 13px !important;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  fill: var(--subtle);
  transition: fill 0.6s ease 1.2s;
}
.ran .dt-ghost-receiver rect {
  stroke: color-mix(in srgb, var(--border-strong) 45%, transparent);
}
.ran .dt-ghost-receiver text {
  fill: color-mix(in srgb, var(--subtle) 45%, transparent);
}

.dt-wait-ghost {
  fill: var(--bg);
  stroke: var(--border-strong);
  stroke-width: 1.5;
  stroke-dasharray: 5 4;
}
.dt-wait-fill {
  fill: url(#dur01v3-hatch);
  stroke: #fbbf24;
  stroke-width: 1.5;
  transform-box: fill-box;
  transform-origin: left center;
  transform: scaleX(0);
  transition: transform 0.7s ease-in-out;
  transition-delay: var(--d);
}
.dt-wait text {
  fill: var(--subtle);
  transition: fill 0.4s ease 0.3s;
}
.ran .dt-wait-fill {
  transform: scaleX(1);
}
.ran .dt-wait text {
  fill: #fbbf24;
  font-weight: 700;
}
/* The cut-off wait has no end: the dashed outline shows what was left. */
.dt-wait:not(.full) .dt-wait-fill {
  stroke: none;
}

.dt-evict {
  opacity: 0;
  transition: opacity 0.3s ease 1s;
}
.ran .dt-evict {
  opacity: 1;
}
.dt-evict line {
  stroke: #f87171;
  stroke-width: 2.5;
}
.dt-evict text {
  fill: #f87171;
  font-size: 14px;
  font-weight: 700;
}

.dt-attempt {
  opacity: 0;
  transition: opacity 0.4s ease;
  transition-delay: var(--d);
}
.ran .dt-attempt {
  opacity: 1;
}
.dt-attempt path {
  fill: none;
  stroke: #f472b6;
  stroke-width: 2;
}
.dt-attempt text {
  font-size: 14px;
  fill: var(--fg-2);
}

.dt-receiver-box {
  fill: var(--card);
  stroke: var(--border-strong);
  stroke-width: 1.5;
}
.dt-receiver-name {
  text-anchor: middle;
  font-size: 13px !important;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  fill: var(--subtle);
}
.dt-stored {
  opacity: 0;
  transition: opacity 0.4s ease;
  transition-delay: var(--d);
}
.ran .dt-stored {
  opacity: 1;
}
.dt-stored rect {
  fill: color-mix(in srgb, #f472b6 14%, transparent);
  stroke: #f472b6;
  stroke-width: 1.5;
}
.dt-stored text {
  text-anchor: middle;
  font-size: 14px;
  font-weight: 700;
  fill: #f472b6;
}
.dt-stored + .dt-stored rect {
  fill: color-mix(in srgb, #f87171 16%, transparent);
  stroke: #f87171;
}
.dt-stored + .dt-stored text {
  fill: #f87171;
}
</style>
