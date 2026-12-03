<script setup lang="ts">
// The Timed Poll as a sequence diagram, one lifeline per service. WorkshopObject (the
// Durable Object that hosts WorkshopRoom) starts the run; PollTimer and ResultsSink
// are the services Exercise 1 adds, drawn dashed; Clock is Effect's own service, the
// one TestClock replaces. Each click sends the next call, top to bottom, and the long
// gap after the sleep shows where the time goes. ResultsSink sits outside the app.
import { useSlideContext } from "@slidev/client"

defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const lanes = [
  {
    name: "WorkshopObject",
    sub: "Durable Object",
    x: 100,
    color: "var(--muted)",
    isNew: false
  },
  {
    name: "PollTimer",
    sub: "new",
    x: 330,
    color: "var(--brand)",
    isNew: true
  },
  {
    name: "WorkshopRoom",
    sub: "WorkshopRoom.ts",
    x: 560,
    color: "#60a5fa",
    isNew: false
  },
  { name: "Clock", sub: "effect", x: 780, color: "#fbbf24", isNew: false },
  {
    name: "ResultsSink",
    sub: "new",
    x: 1020,
    color: "#f472b6",
    isNew: true
  }
] as const
const BOUNDARY = 900

const calls = [
  {
    at: 0,
    from: 100,
    to: 330,
    y: 122,
    label: "run(pollId, \"60 seconds\")",
    color: "var(--muted)",
    back: false
  },
  {
    at: 1,
    from: 330,
    to: 560,
    y: 162,
    label: "activatePoll",
    color: "#60a5fa",
    back: false
  },
  {
    at: 2,
    from: 330,
    to: 780,
    y: 202,
    label: "sleep(\"60 seconds\")",
    color: "#fbbf24",
    back: false
  },
  {
    at: 3,
    from: 330,
    to: 560,
    y: 296,
    label: "closePoll",
    color: "#60a5fa",
    back: false
  },
  {
    at: 3,
    from: 330,
    to: 560,
    y: 330,
    label: "getResults",
    color: "#60a5fa",
    back: false
  },
  {
    at: 4,
    from: 330,
    to: 1020,
    y: 370,
    label: "deliver(snapshot)",
    color: "#f472b6",
    back: false
  },
  {
    at: 5,
    from: 330,
    to: 100,
    y: 412,
    label: "ResultsSnapshot",
    color: "var(--brand)",
    back: true
  }
] as const
</script>

<template>
  <div class="sq" :class="{ still: !live }">
    <svg width="1136" height="440" aria-hidden="true">
      <rect
        class="sq-out"
        :x="BOUNDARY"
        y="0"
        :width="1136 - BOUNDARY + 20"
        height="440"
      />
      <text class="sq-out-label" :x="BOUNDARY + 14" y="434">
        outside the app
      </text>

      <g
        v-for="lane in lanes"
        :key="lane.name"
        :class="{ 'sq-new': lane.isNew }"
        :style="{ '--c': lane.color }"
      >
        <line class="sq-life" :x1="lane.x" y1="70" :x2="lane.x" y2="430" />
        <rect
          class="sq-head"
          :x="lane.x - 86"
          y="10"
          width="172"
          height="56"
          rx="10"
        />
        <text class="sq-head-name" :x="lane.x" y="35" text-anchor="middle">
          {{ lane.name }}
        </text>
        <text class="sq-head-sub" :x="lane.x" y="54" text-anchor="middle">
          {{ lane.sub }}
        </text>
      </g>

      <g class="sq-wait" :class="{ shown: step >= 2 }">
        <rect x="772" y="202" width="16" height="74" rx="4" />
        <text x="800" y="246">60s pass</text>
      </g>

      <g
        v-for="(call, i) in calls"
        :key="i"
        class="sq-call"
        :class="{ shown: step >= call.at, back: call.back }"
        :style="{ '--c': call.color }"
      >
        <line :x1="call.from" :y1="call.y" :x2="call.to" :y2="call.y" />
        <path
          class="sq-head-arrow"
          :d="call.to > call.from
          ? `M ${call.to - 10} ${call.y - 6} L ${call.to} ${call.y} L ${call.to - 10} ${
            call.y + 6
          }`
          : `M ${call.to + 10} ${call.y - 6} L ${call.to} ${call.y} L ${call.to + 10} ${
            call.y + 6
          }`"
        />
        <text :x="Math.min(call.from, call.to) + 14" :y="call.y - 8">
          {{ call.label }}
        </text>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.sq {
  margin-top: 12px;
}
.sq.still * {
  transition: none !important;
}
svg {
  overflow: visible;
}
text {
  font-family: "JetBrains Mono", monospace;
}
.sq-out {
  fill: color-mix(in srgb, #f472b6 5%, transparent);
  stroke: color-mix(in srgb, #f472b6 35%, transparent);
  stroke-dasharray: 8 6;
}
.sq-out-label {
  font-size: 12px;
  fill: #f472b6;
}
.sq-life {
  stroke: var(--border-strong);
  stroke-width: 1.5;
  stroke-dasharray: 4 5;
}
.sq-head {
  fill: var(--bg);
  stroke: var(--c);
  stroke-width: 2;
}
.sq-new .sq-head {
  stroke-dasharray: 6 4;
}
.sq-head-name {
  font-size: 15px;
  font-weight: 700;
  fill: var(--fg);
}
.sq-head-sub {
  font-size: 12px;
  fill: var(--muted);
}
.sq-new .sq-head-sub {
  fill: var(--c);
}
.sq-call {
  opacity: 0;
  transform: translateY(-6px);
  transition: opacity 0.4s ease, transform 0.4s ease;
}
.sq-call.shown {
  opacity: 1;
  transform: none;
}
.sq-call line {
  stroke: var(--c);
  stroke-width: 2.5;
}
.sq-call.back line {
  stroke-dasharray: 6 5;
}
.sq-head-arrow {
  fill: none;
  stroke: var(--c);
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.sq-call text {
  font-size: 14px;
  fill: var(--c);
}
.sq-wait {
  opacity: 0;
  transition: opacity 0.5s ease 0.3s;
}
.sq-wait.shown {
  opacity: 1;
}
.sq-wait rect {
  fill: color-mix(in srgb, #fbbf24 30%, transparent);
  stroke: #fbbf24;
}
.sq-wait text {
  font-size: 13px;
  fill: #fbbf24;
}
</style>
