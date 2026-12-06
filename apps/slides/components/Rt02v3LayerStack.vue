<script setup lang="ts">
// The Timed Poll as a stack of layers: PollTimer on TimedPoll on the
// WorkflowEngine socket on storage. Only the bottom bar changes.
// Step 0: Exercise 3's stack, WorkflowEngine.layerMemory in isolate memory.
// Step 1: the bottom bar swaps to ClusterEngine.layer over the object's SQLite;
//         the memory bar drops out and is parked on the right.
// Step 2: the bars above are marked unchanged, and the one-line diff in
//         WorkshopObject.ts appears.
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const at = (n: number) => computed(() => !live || props.step >= n)
const swapped = at(1)
const verdict = at(2)

const upper = [
  { name: "PollTimer", sub: "PollTimer.ts · starts Timed Polls" },
  { name: "TimedPoll", sub: "TimedPoll.ts · the workflow" },
  { name: "WorkflowEngine", sub: "the socket TimedPoll needs" }
] as const

const X = 30
const W = 620
const barY = (i: number) => 20 + i * 74
const H = 60
const baseY = barY(3)
const baseH = 162

const nested = [
  { code: "ClusterWorkflowEngine.layer", note: "journal + durable clocks" },
  { code: "SingleRunner.layer", note: "one-process cluster" },
  { code: "SqlClient", note: "state.raw.storage" }
] as const
</script>

<template>
  <div class="ls" :class="{ still: !live, swapped, verdict }">
    <svg width="1136" height="470" aria-hidden="true">
      <!-- The bars that don't move -->
      <g
        v-for="(b, i) in upper"
        :key="b.name"
        class="ls-bar"
        :class="{ socket: i === 2 }"
      >
        <rect :x="X" :y="barY(i)" :width="W" :height="H" rx="10" />
        <text class="ls-name" :x="X + 24" :y="barY(i) + 37">{{ b.name }}</text>
        <text
          class="ls-sub"
          :x="X + W - 22"
          :y="barY(i) + 36"
          text-anchor="end"
        >
          {{ b.sub }}
        </text>
        <g class="ls-check">
          <circle :cx="X + W + 34" :cy="barY(i) + 30" r="13" />
          <path :d="`M ${X + W + 27} ${barY(i) + 30} l 5 5 l 9 -10`" />
        </g>
      </g>

      <!-- Bottom bar, before: isolate memory -->
      <g class="ls-base mem">
        <rect :x="X" :y="baseY" :width="W" :height="baseH" rx="12" />
        <text class="ls-base-name" :x="X + 24" :y="baseY + 40">
          isolate memory
        </text>
        <text class="ls-code" :x="X + W - 22" :y="baseY + 40" text-anchor="end">
          WorkflowEngine.layerMemory
        </text>
        <text class="ls-body" :x="X + 24" :y="baseY + 92">
          journal and clocks live in the isolate
        </text>
        <text class="ls-body" :x="X + 24" :y="baseY + 120">
          exercise 3 and the unit tests
        </text>
      </g>

      <!-- Bottom bar, after: Durable Object SQLite -->
      <g class="ls-base sql">
        <rect :x="X" :y="baseY" :width="W" :height="baseH" rx="12" />
        <text class="ls-base-name" :x="X + 24" :y="baseY + 38">
          Durable Object SQLite
        </text>
        <text
          class="ls-code strong"
          :x="X + W - 22"
          :y="baseY + 38"
          text-anchor="end"
        >
          ClusterEngine.layer
        </text>
        <g v-for="(n, j) in nested" :key="n.code" class="ls-nest">
          <rect
            :x="X + 20 + j * 14"
            :y="baseY + 56 + j * 34"
            :width="W - 40 - j * 28"
            height="28"
            rx="6"
          />
          <text :x="X + 34 + j * 14" :y="baseY + 75 + j * 34">
            {{ n.code }}
          </text>
          <text
            class="ls-nest-note"
            :x="X + W - 34 - j * 14"
            :y="baseY + 75 + j * 34"
            text-anchor="end"
          >
            {{ n.note }}
          </text>
        </g>
      </g>

      <!-- Right column: what stayed, what left, what changed -->
      <g class="ls-same">
        <path :d="`M ${X + W + 64} ${barY(0) + 6} h 12 V ${barY(2) + H - 6} h -12`" />
        <text class="ls-same-big" :x="X + W + 96" :y="barY(1) + 22">
          0 lines changed
        </text>
        <text class="ls-same-body" :x="X + W + 96" :y="barY(1) + 50">
          PollTimer.ts, TimedPoll.ts
        </text>
        <text class="ls-same-body" :x="X + W + 96" :y="barY(1) + 74">
          and every caller
        </text>
      </g>

      <g class="ls-out">
        <rect x="710" :y="baseY" width="426" height="62" rx="10" />
        <text class="ls-out-tag" x="728" :y="baseY + 25">unplugged</text>
        <text class="ls-out-code" x="728" :y="baseY + 48">
          WorkflowEngine.layerMemory
        </text>
      </g>

      <g class="ls-diff">
        <rect x="710" :y="baseY + 78" width="426" height="84" rx="10" />
        <text class="ls-diff-file" x="728" :y="baseY + 102">
          WorkshopObject.ts
        </text>
        <text class="ls-diff-del" x="728" :y="baseY + 126">
          - Layer.provide(WorkflowEngine.layerMemory)
        </text>
        <text class="ls-diff-add" x="728" :y="baseY + 150">
          + Layer.provide(ClusterEngine.layer)
        </text>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.ls {
  --mem: var(--brand);
  --sql: #60a5fa;
  --bad: #f87171;
  margin-top: 8px;
}
.ls.still * {
  transition: none !important;
}
svg {
  overflow: visible;
}
text {
  font-family: "JetBrains Mono", monospace;
}

/* Upper bars: fixed, neutral */
.ls-bar rect {
  fill: var(--card);
  stroke: var(--border-strong);
  stroke-width: 1.5;
}
.ls-name {
  font-size: 20px;
  font-weight: 700;
  fill: var(--fg);
}
.ls-sub {
  font-size: 14px;
  fill: var(--muted);
}
/* The socket's rim takes the colour of the engine below it */
.ls-bar.socket rect {
  stroke: var(--mem);
  stroke-width: 2;
  transition: stroke 0.5s ease;
}
.swapped .ls-bar.socket rect {
  stroke: var(--sql);
}
.ls-check {
  opacity: 0;
  transition: opacity 0.4s ease;
}
.verdict .ls-check {
  opacity: 1;
}
.ls-check circle {
  fill: color-mix(in srgb, var(--brand) 16%, var(--bg));
  stroke: var(--brand);
  stroke-width: 2;
}
.ls-check path {
  fill: none;
  stroke: var(--brand);
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* Bottom bars */
.ls-base.mem {
  --c: var(--mem);
}
.ls-base.sql {
  --c: var(--sql);
}
.ls-base > rect {
  fill: color-mix(in srgb, var(--c) 12%, var(--bg));
  stroke: var(--c);
  stroke-width: 2;
}
.ls-base-name {
  font-family: "Inter", sans-serif;
  font-size: 22px;
  font-weight: 700;
  fill: var(--fg);
}
.ls-code {
  font-size: 15px;
  fill: var(--c);
}
.ls-code.strong {
  font-weight: 700;
}
.ls-body {
  font-size: 15px;
  fill: var(--fg-2);
}
.ls-nest rect {
  fill: color-mix(in srgb, var(--sql) 8%, var(--card));
  stroke: color-mix(in srgb, var(--sql) 55%, var(--border-strong));
  stroke-width: 1.5;
}
.ls-nest text {
  font-size: 14px;
  fill: var(--fg);
}
.ls-nest .ls-nest-note {
  fill: var(--muted);
}

.ls-base.mem {
  transition: opacity 0.45s ease, transform 0.45s ease;
}
.swapped .ls-base.mem {
  opacity: 0;
  transform: translateY(40px);
}
.ls-base.sql {
  opacity: 0;
  transform: translateY(60px);
  transition: opacity 0.5s ease 0.35s, transform 0.5s ease 0.35s;
}
.swapped .ls-base.sql {
  opacity: 1;
  transform: none;
}

/* Right column */
.ls-out,
.ls-same,
.ls-diff {
  opacity: 0;
  transition: opacity 0.5s ease;
}
.swapped .ls-out {
  opacity: 1;
  transition-delay: 0.5s;
}
.verdict .ls-same,
.verdict .ls-diff {
  opacity: 1;
}
.verdict .ls-diff {
  transition-delay: 0.3s;
}
.ls-out rect {
  fill: var(--card);
  stroke: var(--border-strong);
  stroke-width: 1.5;
  stroke-dasharray: 6 5;
}
.ls-out-tag {
  font-size: 13px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  fill: var(--subtle);
}
.ls-out-code {
  font-size: 15px;
  fill: var(--muted);
  text-decoration: line-through;
}
.ls-same path {
  fill: none;
  stroke: var(--brand);
  stroke-width: 2;
}
.ls-same-big {
  font-family: "Inter", sans-serif;
  font-size: 26px;
  font-weight: 700;
  fill: var(--brand);
}
.ls-same-body {
  font-size: 15px;
  fill: var(--fg-2);
}
.ls-diff rect {
  fill: var(--card);
  stroke: var(--border-strong);
  stroke-width: 1.5;
}
.ls-diff-file {
  font-size: 13px;
  letter-spacing: 0.04em;
  fill: var(--muted);
}
.ls-diff-del,
.ls-diff-add {
  font-size: 15px;
  white-space: pre;
}
.ls-diff-del {
  fill: var(--bad);
}
.ls-diff-add {
  fill: var(--brand);
}
</style>
