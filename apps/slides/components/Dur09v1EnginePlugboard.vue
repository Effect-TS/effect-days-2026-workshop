<script setup lang="ts">
// Lecture 2's plugboard with one new socket. The app box now holds the TimedPoll
// workflow; its only storage requirement is the WorkflowEngine socket at the bottom.
// Step 0: layerMemory plugged in on the test side (Exercise 3).
// Step 1: a persisted engine waits on the production side, unplugged (Lecture 5).
// Step 2: where each engine keeps the journal, and what that means for --evict.
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const at = (n: number) => computed(() => !live || props.step >= n)
const waiting = at(1)
const verdict = at(2)

const middle = [
  { name: "PollTimer", isNew: false },
  { name: "TimedPoll", isNew: true },
  { name: "WorkshopRoom", isNew: false },
  { name: "ResultsSink", isNew: false }
] as const

// The seams from Lecture 2, still there and unchanged.
const oldSeams = ["SqlClient", "FacilitatorIdentity", "WorkshopConfig"] as const
const oldY = (i: number) => 222 + i * 50

const engineY = 396
</script>

<template>
  <div class="ep" :class="{ still: !live, waiting, verdict }">
    <svg width="1136" height="470" aria-hidden="true">
      <!-- The app -->
      <rect class="ep-box" x="380" y="20" width="376" height="430" rx="18" />
      <text class="ep-box-name" x="400" y="54">The app</text>
      <g
        v-for="(m, i) in middle"
        :key="m.name"
        class="ep-tile"
        :class="{ new: m.isNew }"
      >
        <rect
          :x="400 + (i % 2) * 172"
          :y="72 + Math.floor(i / 2) * 54"
          width="164"
          height="44"
          rx="8"
        />
        <circle
          class="ep-led"
          :cx="416 + (i % 2) * 172"
          :cy="94 + Math.floor(i / 2) * 54"
          r="4"
        />
        <text :x="428 + (i % 2) * 172" :y="99 + Math.floor(i / 2) * 54">
          {{ m.name }}
        </text>
      </g>
      <line class="ep-divider" x1="380" y1="186" x2="756" y2="186" />

      <!-- Lecture 2's seams, dimmed: plugged in as before -->
      <g v-for="(s, i) in oldSeams" :key="s" class="ep-old">
        <path :d="`M 389 ${oldY(i)} H 430 M 706 ${oldY(i)} H 747`" />
        <rect x="430" :y="oldY(i) - 17" width="276" height="34" rx="8" />
        <text x="568" :y="oldY(i) + 5" text-anchor="middle">{{ s }}</text>
        <circle cx="380" :cy="oldY(i)" r="7" />
        <circle cx="756" :cy="oldY(i)" r="7" />
      </g>

      <!-- The new socket -->
      <path
        class="ep-trace"
        :d="`M 389 ${engineY} H 420 M 716 ${engineY} H 747`"
      />
      <rect
        class="ep-port"
        x="420"
        :y="engineY - 24"
        width="296"
        height="48"
        rx="10"
      />
      <text class="ep-seam" x="568" :y="engineY + 6" text-anchor="middle">
        WorkflowEngine
      </text>
      <circle class="ep-socket prod" cx="380" :cy="engineY" r="9" />
      <circle class="ep-socket test" cx="756" :cy="engineY" r="9" />

      <!-- Persisted engine, left: waits, unplugged -->
      <g class="ep-dev prod">
        <text class="ep-env" x="135" :y="engineY - 50" text-anchor="middle">
          Lecture 5
        </text>
        <rect x="14" :y="engineY - 34" width="242" height="68" rx="10" />
        <text x="135" :y="engineY - 5" text-anchor="middle">
          ClusterWorkflowEngine
        </text>
        <text x="135" :y="engineY + 18" text-anchor="middle">
          CloudflareWorkflowEngine
        </text>
        <path
          class="ep-cable"
          :d="`M 256 ${engineY} H 371`"
        />
      </g>

      <!-- In-memory engine, right: plugged in now -->
      <g class="ep-dev test">
        <text class="ep-env" x="1001" :y="engineY - 50" text-anchor="middle">
          Exercise 3 · tests
        </text>
        <rect x="886" :y="engineY - 34" width="230" height="68" rx="10" />
        <text x="1001" :y="engineY - 5" text-anchor="middle">
          WorkflowEngine
        </text>
        <text x="1001" :y="engineY + 18" text-anchor="middle">
          .layerMemory
        </text>
        <path
          class="ep-cable"
          :d="`M 886 ${engineY} C 826 ${engineY}, 816 ${engineY}, 765 ${engineY}`"
        />
      </g>

      <!-- Where the journal lives -->
      <g class="ep-note prod">
        <rect x="14" y="222" width="242" height="84" rx="10" />
        <text class="ep-note-head" x="32" y="252">journal in storage</text>
        <text class="ep-note-body" x="32" y="282">survives --evict</text>
      </g>
      <g class="ep-note test">
        <rect x="886" y="222" width="230" height="84" rx="10" />
        <text class="ep-note-head" x="904" y="252">journal in memory</text>
        <text class="ep-note-body" x="904" y="282">--evict loses the run</text>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.ep {
  --prod: #60a5fa;
  --test: var(--brand);
  --bad: #f87171;
  margin-top: 8px;
}
.ep.still * {
  transition: none !important;
}
svg {
  overflow: visible;
}
text {
  font-family: "JetBrains Mono", monospace;
}
.ep-box {
  fill: var(--card);
  stroke: var(--border-strong);
  stroke-width: 2;
}
.ep-box-name {
  font-size: 22px;
  font-weight: 700;
  fill: var(--fg);
  font-family: "Inter", sans-serif;
}
.ep-tile rect {
  fill: var(--bg);
  stroke: var(--border-strong);
}
.ep-tile.new rect {
  stroke: var(--brand);
  stroke-width: 2;
}
.ep-tile text {
  font-size: 14px;
  fill: var(--fg);
}
.ep-led {
  fill: var(--fg-2);
}
.ep-tile.new .ep-led {
  fill: var(--brand);
}
.ep-divider {
  stroke: var(--border-strong);
  stroke-width: 2;
}

/* Old seams: present, unchanged, out of focus */
.ep-old {
  opacity: 0.4;
}
.ep-old path {
  stroke: var(--border-strong);
  stroke-width: 2;
}
.ep-old rect {
  fill: var(--card);
  stroke: var(--border-strong);
  stroke-width: 1.5;
}
.ep-old text {
  font-size: 14px;
  fill: var(--muted);
}
.ep-old circle {
  fill: var(--subtle);
  stroke: var(--subtle);
  stroke-width: 2;
}

/* The new socket takes the colour of what's plugged in: the test engine */
.ep-port {
  fill: color-mix(in srgb, var(--test) 10%, var(--card));
  stroke: var(--test);
  stroke-width: 2;
}
.ep-trace {
  stroke: var(--test);
  stroke-width: 3;
}
.ep-seam {
  font-size: 18px;
  font-weight: 700;
  fill: var(--fg);
}
.ep-socket {
  stroke-width: 3;
}
.ep-socket.test {
  fill: var(--test);
  stroke: var(--test);
}
.ep-socket.prod {
  fill: var(--bg);
  stroke: var(--border-strong);
  transition: stroke 0.4s ease;
}
.waiting .ep-socket.prod {
  stroke: var(--prod);
}

.ep-dev.prod {
  --c: var(--prod);
}
.ep-dev.test {
  --c: var(--test);
}
.ep-dev rect {
  fill: color-mix(in srgb, var(--c) 12%, var(--bg));
  stroke: var(--c);
  stroke-width: 2;
}
.ep-dev text {
  font-size: 14px;
  fill: var(--fg);
}
.ep-dev .ep-env {
  font-size: 13px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  fill: var(--c);
}
.ep-cable {
  fill: none;
  stroke: var(--c);
  stroke-width: 5;
  stroke-linecap: round;
}
/* Waiting plug: dashed rim and a dashed cable into the socket */
.ep-dev.prod rect {
  stroke-dasharray: 6 5;
}
.ep-dev.prod .ep-cable {
  stroke-width: 3;
  stroke-dasharray: 8 6;
  stroke-linecap: butt;
}
.ep-dev.prod {
  opacity: 0;
  transform: translateX(-16px);
  transition: opacity 0.5s ease, transform 0.5s ease;
}
.waiting .ep-dev.prod {
  opacity: 1;
  transform: none;
}

.ep-note {
  opacity: 0;
  transition: opacity 0.5s ease;
}
.ep-note.test {
  transition-delay: 0.3s;
}
.verdict .ep-note {
  opacity: 1;
}
.ep-note rect {
  fill: var(--card);
  stroke: var(--border-strong);
  stroke-width: 1.5;
}
.ep-note-head {
  font-size: 15px;
  font-weight: 700;
  fill: var(--fg);
}
.ep-note-body {
  font-size: 14px;
}
.ep-note.prod .ep-note-body {
  fill: var(--prod);
}
.ep-note.test .ep-note-body {
  fill: var(--bad);
}
</style>
