<script setup lang="ts">
// A sequence diagram, one lifeline per service. Lanes drawn dashed are services that
// don't exist yet. Each call, wait and note appears once the slide reaches its `at`
// click, so a run reads top to bottom. `outside` shades the part of the diagram that
// isn't this app (a browser, a third party).
import { useSlideContext } from "@slidev/client"
import type { Call, Lane, Note, Outside, Wait } from "./sequence"

withDefaults(
  defineProps<{
    step: number
    lanes: ReadonlyArray<Lane>
    calls: ReadonlyArray<Call>
    waits?: ReadonlyArray<Wait>
    notes?: ReadonlyArray<Note>
    outside?: Outside
  }>(),
  { waits: () => [], notes: () => [] }
)
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const arrow = (call: Call) =>
  call.to > call.from
    ? `M ${call.to - 10} ${call.y - 6} L ${call.to} ${call.y} L ${
      call.to - 10
    } ${call.y + 6}`
    : `M ${call.to + 10} ${call.y - 6} L ${call.to} ${call.y} L ${
      call.to + 10
    } ${call.y + 6}`
</script>

<template>
  <div class="sq" :class="{ still: !live }">
    <svg width="1136" height="440" aria-hidden="true">
      <template v-if="outside">
        <!-- Starts level with the lane headers, not the top of the diagram. -->
        <rect
          class="sq-out"
          :x="outside.from"
          y="10"
          :width="outside.to - outside.from"
          height="430"
        />
        <text class="sq-out-label" :x="outside.from + 14" y="434">
          {{ outside.label }}
        </text>
      </template>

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

      <g
        v-for="(wait, i) in waits"
        :key="`w${i}`"
        class="sq-wait"
        :class="{ shown: step >= wait.at }"
      >
        <rect
          :x="wait.x - 8"
          :y="wait.y"
          width="16"
          :height="wait.height"
          rx="4"
        />
        <text :x="wait.x + 20" :y="wait.y + wait.height / 2 + 5">
          {{ wait.label }}
        </text>
      </g>

      <text
        v-for="(note, i) in notes"
        :key="`n${i}`"
        class="sq-note"
        :class="{ shown: step >= note.at }"
        :x="note.x"
        :y="note.y"
      >
        {{ note.text }}
      </text>

      <g
        v-for="(call, i) in calls"
        :key="i"
        class="sq-call"
        :class="{ shown: step >= call.at, back: call.back }"
        :style="{ '--c': call.color }"
      >
        <line :x1="call.from" :y1="call.y" :x2="call.to" :y2="call.y" />
        <path class="sq-head-arrow" :d="arrow(call)" />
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
  fill: color-mix(in srgb, var(--muted) 5%, transparent);
  stroke: var(--border-strong);
  stroke-dasharray: 8 6;
}
.sq-out-label {
  font-size: 12px;
  fill: var(--muted);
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
.sq-wait,
.sq-note {
  opacity: 0;
  transition: opacity 0.5s ease 0.3s;
}
.sq-wait.shown,
.sq-note.shown {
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
/* Notes sit across lifelines: an outline in the background colour keeps them legible. */
.sq-note {
  font-size: 14px;
  fill: var(--muted);
  font-style: italic;
  paint-order: stroke;
  stroke: var(--bg);
  stroke-width: 8px;
  stroke-linejoin: round;
}
</style>
