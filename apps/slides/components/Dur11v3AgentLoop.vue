<script setup lang="ts">
// Lecture 3's agent loop (AgentLoopZoom), run again against the workflow version of the
// Timed Poll. The trace plane holds only Dur11Traces: Exercise 2's trace above the
// workflow's, at full size. Same three planes at increasing depth: metric, trace, log. Click 0 shows the
// stack from the side. Click 1 faces the metric, where the counters now agree. Click 2
// dollies into one run's trace: the engine's span names, and two delivery attempts that
// carry the same Idempotency-Key. Click 3 dollies into the logs, where the receiver stored
// the results once and skipped the repeat.
//
// The trace follows a real spike run (see Dur11Traces). The key is the real value for
// pollId 42; counts and timestamps are illustrative. Print and export show the
// side view with every ring, so the static frame tells the whole story.
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const KEY = "458ea40da8a3e3d8e62280192bedfc3a"

// Plane k sits GAP pixels behind plane k - 1.
const GAP = 900
const planes = ["metric", "trace", "log"] as const

// 0 is the side view; 1 to 3 face plane 0 to 2.
const view = computed(() => (live ? Math.min(props.step, 3) : 0))

const world = computed(() => {
  const v = view.value
  if (v === 0) {
    return `translate3d(0px, 20px, -1500px) rotateX(6deg) rotateY(-38deg) translate3d(0px, 0px, ${GAP}px)`
  }
  return `translate3d(0px, 0px, 0px) rotateX(0deg) rotateY(0deg) translate3d(0px, 0px, ${
    (v - 1) * GAP
  }px)`
})

const planeState = (i: number) => {
  const v = view.value
  if (v === 0) return "side"
  if (i < v - 1) return "passed"
  if (i === v - 1) return "focus"
  return "behind"
}
const ringed = (i: number) => !live || view.value === 0 || view.value - 1 === i

// The counters over the last ten minutes, as cumulative step lines. Both climb one per
// run now, so received sits on top of closed.
const W = 1000
const H = 300
const runs = [1.2, 3.8, 6.2, 8.7]
const xAt = (min: number) => 40 + (min / 10) * (W - 60)
const yAt = (v: number) => H - 24 - (v / 5) * (H - 48)
const stepLine = (per: number) => {
  let d = `M ${xAt(0)} ${yAt(0)}`
  runs.forEach((at, i) => {
    d += ` H ${xAt(at)} V ${yAt((i + 1) * per)}`
  })
  return d + ` H ${xAt(10)}`
}

const logs = [
  {
    t: "16:52:31",
    msg: "Webhook stored Poll 42",
    chips: ["Tabs: 12, Spaces: 5", `key=${KEY.slice(0, 8)}…`],
    kept: true
  },
  {
    t: "16:52:33",
    msg: "Webhook skipped Poll 42: key already stored",
    chips: [`key=${KEY.slice(0, 8)}…`],
    kept: false
  }
]
</script>

<template>
  <div class="d11" :class="{ still: !live }">
    <div class="d11-world" :style="{ transform: world }">
      <section
        v-for="(plane, i) in planes"
        :key="plane"
        class="d11-plane"
        :class="[plane, planeState(i)]"
        :style="{ transform: `translate3d(-550px, -245px, ${-i * GAP}px)` }"
      >
        <header v-if="plane !== 'trace'" class="d11-head">
          <span class="d11-kind">{{ plane }}</span>
          <span v-if="plane === 'metric'" class="d11-what">
            workshop_timed_polls_* vs workshop_webhook_received_total
          </span>
          <span v-else class="d11-what">span: POST /api/dev/webhook</span>
        </header>

        <!-- Metric: both invariants hold. -->
        <template v-if="plane === 'metric'">
          <div class="d11-checks">
            <div class="d11-check" :class="{ ring: ringed(0) }">
              <span>started <b>4</b> = closed <b>4</b> + failed <b>0</b></span>
              <i>✓</i>
            </div>
            <div class="d11-check" :class="{ ring: ringed(0) }">
              <span>received <b>4</b> = closed <b>4</b></span>
              <i>✓</i>
            </div>
          </div>
          <svg class="d11-chart" :viewBox="`0 0 ${W} ${H}`">
            <line
              v-for="v in [0, 2, 4]"
              :key="v"
              class="d11-grid"
              :x1="xAt(0)"
              :x2="xAt(10)"
              :y1="yAt(v)"
              :y2="yAt(v)"
            />
            <text
              v-for="v in [0, 2, 4]"
              :key="`t${v}`"
              class="d11-tick"
              :x="xAt(0) - 12"
              :y="yAt(v) + 5"
              text-anchor="end"
            >
              {{ v }}
            </text>
            <path class="d11-line closed" :d="stepLine(1)" />
            <path class="d11-line received" :d="stepLine(1)" />
            <text class="d11-label closed" :x="xAt(0.3)" :y="yAt(4.9)">
              closed 4
            </text>
            <text class="d11-label received" :x="xAt(2.4)" :y="yAt(4.9)">
              received 4
            </text>
            <text class="d11-label muted" :x="xAt(5.2)" :y="yAt(4.9)">
              no gap
            </text>
          </svg>
        </template>

        <!-- Trace: Exercise 2's run above the workflow's, scaled to fit the plane. -->
        <div v-else-if="plane === 'trace'" class="d11-traces">
          <Dur11Traces :step="2" />
        </div>

        <!-- Log: one store, one skip. -->
        <div v-else class="d11-logs">
          <div
            v-for="(row, j) in logs"
            :key="j"
            class="d11-log"
            :class="{ ring: row.kept && ringed(2), skipped: !row.kept }"
          >
            <div class="d11-log-top">
              <span class="d11-time">{{ row.t }}</span>
              <span class="d11-level">INFO</span>
              <span class="d11-msg">{{ row.msg }}</span>
            </div>
            <div class="d11-chips">
              <span v-for="chip in row.chips" :key="chip">{{ chip }}</span>
            </div>
          </div>
          <div class="d11-once">stored once</div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.d11 {
  --c-ok: var(--brand);
  --c-bad: #f87171;
  --c-act: #60a5fa;
  --c-clock: #fbbf24;
  --c-hook: #a78bfa;
  --c-ring: #fbbf24;
  position: relative;
  height: 500px;
  perspective: 1400px;
  perspective-origin: 50% 50%;
  overflow: hidden;
}
.d11.still * {
  transition: none !important;
  animation: none !important;
}
.d11-world {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 0;
  height: 0;
  transform-style: preserve-3d;
  transition: transform 1.3s cubic-bezier(0.65, 0, 0.35, 1);
}
.d11-plane {
  position: absolute;
  left: 0;
  top: 0;
  width: 1100px;
  height: 490px;
  padding: 16px 22px;
  border: 1px solid var(--border-strong);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 94%, transparent);
  box-shadow: 0 30px 80px rgb(0 0 0 / 0.5);
  backface-visibility: hidden;
  transition: opacity 0.9s ease;
}
.d11-plane.side {
  background: color-mix(in srgb, var(--card) 97%, transparent);
}
.d11-plane.passed,
.d11-plane.behind {
  opacity: 0;
}
.d11-plane.focus {
  opacity: 1;
}
.d11-head {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-bottom: 14px;
  font-family: "JetBrains Mono", monospace;
}
.d11-kind {
  padding: 2px 10px;
  border: 1px solid color-mix(in srgb, var(--brand) 40%, transparent);
  border-radius: 6px;
  font-size: 15px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--brand);
}
.d11-what {
  font-size: 14px;
  color: var(--muted);
}

/* Metric */
.d11-checks {
  display: flex;
  gap: 14px;
  margin-bottom: 8px;
}
.d11-check {
  flex: 1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 9px 14px;
  border: 1px solid color-mix(in srgb, var(--brand) 45%, transparent);
  border-radius: 8px;
  font-family: "JetBrains Mono", monospace;
  font-size: 18px;
  color: var(--fg-2);
  transition: box-shadow 0.4s ease 0.9s;
}
.d11-check b {
  color: var(--fg);
}
.d11-check i {
  font-style: normal;
  font-weight: 700;
  color: var(--brand);
}
.d11-check.ring {
  box-shadow: 0 0 0 3px var(--bg), 0 0 0 6px var(--c-ring);
}
.d11-chart {
  width: 100%;
  height: 340px;
  overflow: visible;
}
.d11-grid {
  stroke: var(--border);
  stroke-dasharray: 4 6;
}
.d11-tick {
  font-family: "JetBrains Mono", monospace;
  font-size: 14px;
  fill: var(--subtle);
}
.d11-line {
  fill: none;
}
.d11-line.closed {
  stroke: var(--c-ok);
  stroke-width: 7;
}
.d11-line.received {
  stroke: var(--c-hook);
  stroke-width: 2.5;
  stroke-dasharray: 8 6;
}
.d11-label {
  font-family: "JetBrains Mono", monospace;
  font-size: 17px;
  font-weight: 700;
}
.d11-label.closed {
  fill: var(--c-ok);
}
.d11-label.received {
  fill: var(--c-hook);
}
.d11-label.muted {
  fill: var(--muted);
  font-weight: 400;
}

/* Trace */
/* The trace plane has no header: the two traces fill it at full size. */
.d11-traces {
  width: 100%;
}

/* Log */
.d11-logs {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin-top: 22px;
}
.d11-log {
  padding: 16px 20px;
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  background: #111113;
  font-family: "JetBrains Mono", monospace;
  transition: box-shadow 0.4s ease 0.9s;
}
.d11-log.ring {
  box-shadow: 0 0 0 3px var(--bg), 0 0 0 6px var(--c-ring);
}
.d11-log.skipped {
  opacity: 0.55;
}
.d11-log-top {
  display: flex;
  gap: 16px;
  align-items: baseline;
  font-size: 21px;
}
.d11-time {
  color: var(--subtle);
}
.d11-level {
  color: var(--brand);
  font-weight: 700;
}
.d11-msg {
  color: var(--fg);
}
.d11-chips {
  display: flex;
  gap: 10px;
  margin-top: 12px;
  font-size: 15px;
}
.d11-chips span {
  padding: 3px 10px;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  color: var(--muted);
}
.d11-once {
  align-self: flex-end;
  padding: 6px 16px;
  border: 1px solid var(--brand);
  border-radius: 999px;
  font-family: "JetBrains Mono", monospace;
  font-size: 20px;
  font-weight: 700;
  color: var(--brand);
}
</style>
