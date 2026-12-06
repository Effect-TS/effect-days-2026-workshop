<script setup lang="ts">
// The agent's loop as a drill-down through three planes at increasing depth: a metric
// chart, the trace of one run, that run's log lines. Click 0 shows the stack from the
// side. Click 1 swings the camera round to face the chart, where the gap between the two
// counters is ringed. Click 2 dollies through the gap into the trace, where the failed
// delivery and the webhook it still reached are ringed. Click 3 dollies through that span
// into its log lines. CSS 3D only: the world is rotated and translated, and a plane the
// camera passes fades out.
//
// `mini` drops the captions and scales everything down, for AgentLoopCombined's narrow column. Print
// and export show the overview with every ring, so the static frame tells the whole story.
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"
import { TRACE_ID } from "./AgentLoopData"

const props = withDefaults(defineProps<{ step: number; mini?: boolean }>(), {
  mini: false
})
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

// Plane k sits GAP pixels behind plane k - 1.
const GAP = 700
const planes = ["metric", "trace", "log"] as const

// 0 is the side view; 1 to 3 face plane 0 to 2.
const view = computed(() => {
  if (!live) return 0
  return Math.min(props.step, 3)
})
// The narrow column scales the whole world, depth included, so the camera moves match.
const scale = computed(() => (props.mini ? 0.46 : 1))

const world = computed(() => {
  const v = view.value
  const s = `scale3d(${scale.value}, ${scale.value}, ${scale.value}) `
  if (v === 0) {
    // Rotate about the middle plane and push the stack back so all three fit: swung
    // sideways on the full slide, tipped back into a column of slabs in the mini view.
    const turn = props.mini
      ? "translate3d(0px, -10px, -1050px) rotateX(40deg) rotateY(0deg)"
      : "translate3d(0px, 30px, -980px) rotateX(6deg) rotateY(-38deg)"
    return s + `${turn} translate3d(0px, 0px, ${GAP}px)`
  }
  return s +
    `translate3d(0px, 0px, 0px) rotateX(0deg) rotateY(0deg) translate3d(0px, 0px, ${
      (v - 1) * GAP
    }px)`
})

// A plane the camera has passed fades out; planes behind the focused one are hidden by it.
const planeState = (i: number) => {
  const v = view.value
  if (v === 0) return "side"
  if (i < v - 1) return "passed"
  if (i === v - 1) return "focus"
  return "behind"
}
const ringed = (i: number) => !live || view.value === 0 || view.value - 1 === i

// The two counters over the last ten minutes, as cumulative step lines.
const W = 640
const H = 230
const runs = [1.2, 3.8, 6.2, 8.7]
const xAt = (min: number) => 40 + (min / 10) * (W - 60)
const yAt = (v: number) => H - 30 - (v / 8) * (H - 60)
const stepLine = (per: number) => {
  let d = `M ${xAt(0)} ${yAt(0)}`
  runs.forEach((at, i) => {
    d += ` H ${xAt(at)} V ${yAt((i + 1) * per)}`
  })
  return d + ` H ${xAt(10)}`
}

const spans = [
  { name: "PollTimer.run", depth: 0, x: 0, w: 100, kind: "root" },
  { name: "WorkshopRoom.activatePoll", depth: 1, x: 1, w: 6, kind: "room" },
  { name: "WorkshopRoom.closePoll", depth: 1, x: 32, w: 5, kind: "room" },
  // The first attempt times out at 1 s; the cold receiver answers at 1.5 s.
  {
    name: "ResultsSink.deliver",
    depth: 1,
    x: 39,
    w: 26,
    kind: "error",
    ring: true
  },
  {
    name: "POST /api/dev/webhook",
    depth: 2,
    x: 40,
    w: 39,
    kind: "hook",
    ring: true
  },
  // The retry, 2 s later, finds it warm.
  { name: "ResultsSink.deliver", depth: 1, x: 91, w: 7, kind: "sink" },
  { name: "POST /api/dev/webhook", depth: 2, x: 92, w: 5, kind: "hook" }
] as const
</script>

<template>
  <div class="alz" :class="{ still: !live, mini, side: view === 0 }">
    <div class="alz-world" :style="{ transform: world }">
      <section
        v-for="(plane, i) in planes"
        :key="plane"
        class="alz-plane"
        :class="[plane, planeState(i)]"
        :style="{ transform: `translate3d(-380px, -205px, ${-i * GAP}px)` }"
      >
        <header class="alz-head">
          <span class="alz-kind">{{ plane }}</span>
          <span v-if="plane === 'metric'" class="alz-what">
            workshop_webhook_received_total vs workshop_timed_polls_closed_total
          </span>
          <span v-else-if="plane === 'trace'" class="alz-what">
            PollTimer.run · {{ TRACE_ID.slice(0, 8) }}…
          </span>
          <span v-else class="alz-what"
          >trace_id={{ TRACE_ID.slice(0, 8) }}…</span>
        </header>

        <!-- Metric: received climbs two per run, closed one per run. -->
        <svg
          v-if="plane === 'metric'"
          class="alz-chart"
          :viewBox="`0 0 ${W} ${H}`"
        >
          <line
            v-for="v in [0, 4, 8]"
            :key="v"
            class="alz-grid"
            :x1="xAt(0)"
            :x2="xAt(10)"
            :y1="yAt(v)"
            :y2="yAt(v)"
          />
          <text
            v-for="v in [0, 4, 8]"
            :key="`t${v}`"
            class="alz-tick"
            :x="xAt(0) - 12"
            :y="yAt(v) + 5"
            text-anchor="end"
          >
            {{ v }}
          </text>
          <path
            class="alz-gap"
            :d="`${stepLine(2)} V ${yAt(4)} H ${xAt(runs[3])} V ${yAt(3)} H ${
              xAt(runs[2])
            } V ${yAt(2)} H ${xAt(runs[1])} V ${yAt(1)} H ${xAt(runs[0])} V ${yAt(0)} Z`"
          />
          <path class="alz-line bad" :d="stepLine(2)" />
          <path class="alz-line ok" :d="stepLine(1)" />
          <text class="alz-label bad" :x="xAt(0.3)" y="8">received 8</text>
          <text class="alz-label ok" :x="xAt(2.6)" y="8">closed 4</text>
          <ellipse
            class="alz-ring"
            :class="{ on: ringed(0) }"
            :cx="xAt(9.35)"
            :cy="yAt(6)"
            rx="30"
            ry="58"
          />
        </svg>

        <!-- Trace: the run's spans, as on "The trace writes itself". -->
        <div v-else-if="plane === 'trace'" class="alz-trace">
          <div v-for="(span, j) in spans" :key="j" class="alz-row">
            <div
              class="alz-name"
              :style="{ paddingLeft: `${span.depth * 18}px` }"
            >
              <i class="alz-dot" :class="span.kind"></i>{{ span.name }}
            </div>
            <div class="alz-lane">
              <div
                class="alz-bar"
                :class="[span.kind, { ring: 'ring' in span && ringed(1) }]"
                :style="{ left: `${span.x}%`, width: `${span.w}%` }"
              >
                <span v-if="span.kind === 'error'">✕ timeout</span>
              </div>
            </div>
          </div>
          <div class="alz-sleep">Effect.sleep 10 s</div>
        </div>

        <!-- Log: what the webhook stored, once per attempt. -->
        <div v-else class="alz-logs">
          <div
            v-for='(row, j) in [
              { t: "14:28:51", span: "9a4c1e7b2d3f5a60" },
              { t: "14:28:53", span: "e2b7d90c4a1f3865" }
            ]'
            :key="j"
            class="alz-log"
            :class="{ ring: j === 0 && ringed(2) }"
          >
            <div class="alz-log-top">
              <span class="alz-time">{{ row.t }}</span>
              <span class="alz-level">INFO</span>
              <span class="alz-msg">Webhook stored Poll 7</span>
            </div>
            <div class="alz-chips">
              <span class="dup">"Tabs or spaces?"</span>
              <span class="dup">Tabs: 12, Spaces: 5</span>
              <span>span_id={{ row.span.slice(0, 8) }}…</span>
            </div>
          </div>
        </div>
      </section>
    </div>

    <ol v-if="mini" class="alz-depth mono">
      <li
        v-for="(plane, i) in planes"
        :key="plane"
        :class="{ on: live && view === i + 1 }"
      >
        <b>{{ i + 1 }}</b> {{ plane }}
      </li>
    </ol>
  </div>
</template>

<style scoped>
.alz {
  --c-ok: var(--brand);
  --c-bad: #f87171;
  --c-room: #60a5fa;
  --c-hook: #a78bfa;
  --c-ring: #fbbf24;
  position: relative;
  height: 500px;
  perspective: 1000px;
  perspective-origin: 50% 45%;
  overflow: hidden;
}
.alz.mini {
  height: 100%;
}
.alz.still * {
  transition: none !important;
  animation: none !important;
}
.alz-world {
  position: absolute;
  left: 50%;
  top: 45%;
  width: 0;
  height: 0;
  transform-style: preserve-3d;
  transition: transform 1.3s cubic-bezier(0.65, 0, 0.35, 1);
}
.alz.mini .alz-world {
  top: 50%;
}
.alz-plane {
  position: absolute;
  left: 0;
  top: 0;
  width: 760px;
  height: 410px;
  padding: 16px 22px;
  border: 1px solid var(--border-strong);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 94%, transparent);
  box-shadow: 0 30px 80px rgb(0 0 0 / 0.5);
  backface-visibility: hidden;
  transition: opacity 0.9s ease;
}
.alz-plane.side {
  background: color-mix(in srgb, var(--card) 97%, transparent);
}
.alz-plane.passed {
  opacity: 0;
}
.alz-plane.behind {
  opacity: 0;
  transition-delay: 0s;
}
.alz-plane.focus {
  opacity: 1;
}
.alz-head {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-bottom: 14px;
  font-family: "JetBrains Mono", monospace;
}
.alz-kind {
  padding: 2px 10px;
  border: 1px solid color-mix(in srgb, var(--brand) 40%, transparent);
  border-radius: 6px;
  font-size: 15px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--brand);
}
.alz-what {
  font-size: 14px;
  color: var(--muted);
}

/* Metric */
.alz-chart {
  width: 100%;
  height: 330px;
  overflow: visible;
}
.alz-grid {
  stroke: var(--border);
  stroke-dasharray: 4 6;
}
.alz-tick {
  font-family: "JetBrains Mono", monospace;
  font-size: 14px;
  fill: var(--subtle);
}
.alz-gap {
  fill: color-mix(in srgb, #f87171 14%, transparent);
}
.alz-line {
  fill: none;
  stroke-width: 3.5;
}
.alz-line.ok {
  stroke: var(--c-ok);
}
.alz-line.bad {
  stroke: var(--c-bad);
}
.alz-label {
  font-family: "JetBrains Mono", monospace;
  font-size: 17px;
  font-weight: 700;
}
.alz-label.ok {
  fill: var(--c-ok);
}
.alz-label.bad {
  fill: var(--c-bad);
}
.alz-ring {
  fill: none;
  stroke: var(--c-ring);
  stroke-width: 3;
  stroke-dasharray: 8 6;
  opacity: 0;
  transition: opacity 0.4s ease 0.9s;
}
.alz-ring.on {
  opacity: 1;
}

/* Trace */
.alz-trace {
  position: relative;
}
.alz-row {
  display: grid;
  grid-template-columns: 250px 1fr;
  align-items: center;
  height: 44px;
}
.alz-name {
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: "JetBrains Mono", monospace;
  font-size: 14px;
  color: var(--fg-2);
  white-space: nowrap;
}
.alz-dot {
  flex-shrink: 0;
  width: 9px;
  height: 9px;
  border-radius: 50%;
}
.alz-lane {
  position: relative;
  height: 100%;
}
.alz-bar {
  position: absolute;
  top: 9px;
  height: 26px;
  border-radius: 5px;
  display: grid;
  place-items: center;
  font-family: "JetBrains Mono", monospace;
  font-size: 13px;
  font-weight: 700;
  color: #0b0b0c;
  white-space: nowrap;
  transition: box-shadow 0.4s ease 0.9s;
}
.root {
  background: var(--brand);
}
.room {
  background: var(--c-room);
}
.error {
  background: var(--c-bad);
}
.hook {
  background: var(--c-hook);
}
.sink {
  background: #f472b6;
}
.alz-bar.ring {
  box-shadow: 0 0 0 3px var(--bg), 0 0 0 6px var(--c-ring);
}
.alz-sleep {
  position: absolute;
  top: 44px;
  bottom: 0;
  left: calc(250px + (100% - 250px) * 0.08);
  width: calc((100% - 250px) * 0.23);
  display: grid;
  place-items: center;
  border-left: 1px dashed #fbbf24;
  border-right: 1px dashed #fbbf24;
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, #fbbf24 10%, transparent) 0 10px,
    transparent 10px 20px
  );
  font-family: "JetBrains Mono", monospace;
  font-size: 12px;
  color: #fbbf24;
  writing-mode: vertical-rl;
}

/* Log */
.alz-logs {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin-top: 26px;
}
.alz-log {
  padding: 16px 20px;
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  background: #111113;
  font-family: "JetBrains Mono", monospace;
  transition: box-shadow 0.4s ease 0.9s;
}
.alz-log.ring {
  box-shadow: 0 0 0 3px var(--bg), 0 0 0 6px var(--c-ring);
}
.alz-log-top {
  display: flex;
  gap: 16px;
  align-items: baseline;
  font-size: 18px;
}
.alz-time {
  color: var(--subtle);
}
.alz-level {
  color: var(--brand);
  font-weight: 700;
}
.alz-msg {
  color: var(--fg);
}
.alz-chips {
  display: flex;
  gap: 10px;
  margin-top: 12px;
  font-size: 15px;
}
.alz-chips span {
  padding: 3px 10px;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  color: var(--muted);
}
.alz-chips .dup {
  color: #f472b6;
  border-color: color-mix(in srgb, #f472b6 40%, transparent);
}

/* Depth gauge (mini) */
.alz-depth {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 18px;
  display: flex;
  justify-content: center;
  gap: 22px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 14px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.alz-depth li {
  color: var(--subtle);
  transition: color 0.4s ease;
}
.alz-depth li.on {
  color: var(--fg);
}
.alz-depth b {
  color: var(--brand);
  margin-right: 4px;
}
</style>
