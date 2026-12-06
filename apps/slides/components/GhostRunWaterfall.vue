<script setup lang="ts">
// Slide 1's waterfall again, for a run whose Durable Object is evicted mid-sleep. The
// timer runs under state.waitUntil, so the starting call's exporters stay open until the
// timer ends; the eviction means they never flush, and every Durable Object span of that
// call is lost, activatePoll included. The Worker's request is a separate event, so its
// span still arrives, with nothing from the Durable Object under it. Counters survive:
// started is one ahead of closed.
// Span names sit on the bars, so the trace takes the full width, and small callouts
// anchored to the trace carry the point of each click.
// step 0: the run · 1: eviction · 2: the Durable Object's spans are lost
// 3: what's left of the Worker · 4: the counters, in their own panel below the trace
import { useSlideContext } from "@slidev/client"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

// Not to scale, as on slide 1: x and w are percentages of the lane, and the axis
// breaks across the sleep.
const SLEEP = { x: 26, w: 24 }
const EVICT = 46
const ticks = [
  { x: 0, label: "0 s" },
  { x: 52, label: "60.0 s" },
  { x: 100, label: "61.4 s" }
]

const colors = {
  Worker: "#c4b5fd",
  PollTimer: "var(--brand)",
  WorkshopRoom: "#60a5fa",
  ResultsSink: "#f472b6"
} as const

type Span = {
  name: string
  service: keyof typeof colors
  x: number
  w: number
  // ran: ended before the eviction · open: running when it hit · never: after it
  state: "ran" | "open" | "never"
  // where the name goes: on the bar, or beside it
  label: "inside" | "right" | "left"
}

const doSpans: ReadonlyArray<Span> = [
  {
    name: "PollTimer.run",
    service: "PollTimer",
    x: 0,
    w: EVICT,
    state: "open",
    label: "inside"
  },
  {
    name: "WorkshopRoom.activatePoll",
    service: "WorkshopRoom",
    x: 1,
    w: 5,
    state: "ran",
    label: "right"
  },
  {
    name: "WorkshopRoom.closePoll",
    service: "WorkshopRoom",
    x: 52,
    w: 8,
    state: "never",
    label: "right"
  },
  {
    name: "WorkshopRoom.getResults",
    service: "WorkshopRoom",
    x: 61,
    w: 7,
    state: "never",
    label: "right"
  },
  {
    name: "ResultsSink.deliver",
    service: "ResultsSink",
    x: 76,
    w: 12,
    state: "never",
    label: "left"
  }
]

// The run's counters: started is incremented before the sleep, closed when the run
// finishes, so the vanished run shows up as started one ahead of closed.
const counters = [
  {
    name: "workshop.timed_polls.started",
    value: 12,
    color: "var(--brand)",
    spark: "0,22 14,20 26,17 38,14 50,11 62,8 72,5 80,3"
  },
  {
    name: "workshop.timed_polls.closed",
    value: 11,
    color: "var(--fg)",
    spark: "0,22 14,20 26,17 38,14 50,11 62,8 72,8 80,8"
  }
]

const pct = (n: number) => `${n}%`
// A position on the lane, for overlays placed on the whole grid.
const atX = (x: number) =>
  `calc(var(--pad) + (100% - 2 * var(--pad)) * ${x / 100})`
const evicted = () => props.step >= 1
const lost = () => props.step >= 2
const is = (n: number) => props.step === n
</script>

<template>
  <div
    class="gr-wrap"
    :class="{ still: !live, counted: step >= 4 }"
  >
    <div
      class="gr"
      :class="{ still: !live, evicted: evicted(), lost: lost() }"
    >
      <header class="gr-head">
        <div class="gr-title mono">
          <span class="gr-dot" :style="{ background: colors.PollTimer }"></span>
          Timed Poll · poll 7
        </div>
      </header>

      <div class="gr-grid">
        <div class="gr-axis mono">
          <span
            v-for="t in ticks"
            :key="t.x"
            class="gr-tick"
            :style="{ left: pct(t.x) }"
          >{{ t.label }}</span>
          <span class="gr-break" :style="{ left: pct(SLEEP.x + SLEEP.w / 2) }"
          >≈</span>
        </div>

        <div class="gr-group mono">Worker</div>
        <div class="gr-lane">
          <i
            v-for="t in ticks"
            :key="t.x"
            class="gr-grid-line"
            :style="{ left: pct(t.x) }"
          ></i>
          <div
            class="gr-bar"
            :style="{ left: '0%', width: '2.5%', '--c': colors.Worker }"
          >
          </div>
          <span class="gr-label right worker mono" :style="{ left: '2.5%' }">
            POST /api/facilitator/polls/:pollId/timer <span>· RPC →
              WorkshopObject</span>
          </span>
        </div>

        <div class="gr-group mono">Durable Object</div>
        <div
          v-for="(span, i) in doSpans"
          :key="i"
          class="gr-lane gr-do"
          :class="span.state"
        >
          <i
            v-for="t in ticks"
            :key="t.x"
            class="gr-grid-line"
            :style="{ left: pct(t.x) }"
          ></i>
          <div
            class="gr-bar"
            :class="span.state"
            :style="{
              left: pct(span.x),
              width: pct(span.w),
              '--c': colors[span.service]
            }"
          >
            <span v-if="span.label === 'inside'" class="gr-label inside mono">{{
              span.name
            }}</span>
          </div>
          <span
            v-if="span.label === 'right'"
            class="gr-label right mono"
            :style="{ left: pct(span.x + span.w) }"
          >{{ span.name }}</span>
          <span
            v-if="span.label === 'left'"
            class="gr-label left mono"
            :style="{ right: pct(100 - span.x) }"
          >{{ span.name }}</span>
        </div>

        <div
          class="gr-sleep"
          :style="{
            left: atX(SLEEP.x),
            width: `calc((100% - 2 * var(--pad)) * ${SLEEP.w / 100})`
          }"
        >
          <div class="gr-sleep-label mono">
            <b>Effect.sleep</b>
            <span>60 s</span>
          </div>
        </div>

        <div class="gr-evict" :style="{ left: atX(EVICT) }">
          <span class="gr-evict-mark mono">evicted</span>
        </div>

        <!-- Callouts: one point per click, anchored to what it describes. -->
        <div
          class="gr-callout from-left danger"
          :class="{ shown: is(1) }"
          :style="{ left: `calc(${atX(EVICT)} + 14px)`, top: '108px' }"
        >
          <b>Durable Object evicted</b>
        </div>
        <div
          class="gr-callout from-left"
          :class="{ shown: is(2) }"
          :style="{ left: `calc(${atX(EVICT)} + 14px)`, top: '136px' }"
        >
          <b>Never exported</b>
          <span>open spans aren't sent, and the call never flushed</span>
        </div>
        <div
          class="gr-callout from-left ok inline"
          :class="{ shown: is(3) }"
          :style="{ left: atX(29), top: '64px' }"
        >
          <b>Exported</b>
          <span>the Worker's request is its own event</span>
        </div>
        <div
          class="gr-callout from-top"
          :class="{ shown: is(3) }"
          :style="{ left: atX(12), top: '118px' }"
        >
          <b>Nothing from the Durable Object</b>
          <span>looks the same as a call still running</span>
        </div>
      </div>
    </div>

    <!-- A different signal: counters from the metrics backend, not spans. -->
    <section class="gr-metrics">
      <div class="gr-metrics-kind mono"><b>Metrics</b></div>
      <div v-for="c in counters" :key="c.name" class="gr-counter mono">
        <span class="gr-counter-name">{{ c.name }}</span>
        <svg class="gr-spark" viewBox="0 0 80 24" aria-hidden="true">
          <polyline :points="c.spark" :style="{ stroke: c.color }" />
        </svg>
        <b class="gr-counter-value" :style="{ color: c.color }">{{
          c.value
        }}</b>
      </div>
    </section>
  </div>
</template>

<style scoped>
.gr {
  --row: 46px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  overflow: hidden;
}
.gr.still * {
  transition: none !important;
  animation: none !important;
}
.gr-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 64px;
  padding: 0 22px;
  border-bottom: 1px solid var(--border);
  background: var(--card);
}
.gr-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 16px;
  font-weight: 600;
  color: var(--fg);
}
.gr-dot {
  flex-shrink: 0;
  width: 9px;
  height: 9px;
  border-radius: 50%;
}

/* The counters sit under the trace, as their own panel, until the last click. */
.gr-wrap.still * {
  transition: none !important;
  animation: none !important;
}
.gr-metrics {
  display: flex;
  align-items: stretch;
  gap: 14px;
  margin-top: 14px;
  opacity: 0;
  transform: translateY(6px);
  transition: opacity 0.5s ease, transform 0.5s ease;
}
.gr-wrap.counted .gr-metrics {
  opacity: 1;
  transform: none;
}
.gr-metrics-kind {
  display: flex;
  align-items: center;
  padding: 0 4px;
  width: 92px;
}
.gr-metrics-kind b {
  font-size: 13px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--brand);
}
.gr-counter {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 18px;
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  background: var(--card);
}
.gr-counter-name {
  flex: 1;
  font-size: 14px;
  font-weight: 600;
  color: var(--fg);
}
.gr-spark {
  width: 80px;
  height: 24px;
}
.gr-spark polyline {
  fill: none;
  stroke-width: 2;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.gr-counter-value {
  min-width: 44px;
  text-align: right;
  font-size: 30px;
  line-height: 1;
  font-weight: 700;
}

.gr-grid {
  --pad: 22px;
  position: relative;
  padding: 4px var(--pad) 12px;
}
.gr-axis {
  position: relative;
  height: 28px;
  border-bottom: 1px solid var(--border);
}
.gr-tick {
  position: absolute;
  bottom: 6px;
  white-space: nowrap;
  transform: translateX(-50%);
  font-size: 12px;
  color: var(--subtle);
}
.gr-tick:first-child {
  transform: none;
}
.gr-tick:nth-child(3) {
  transform: translateX(-100%);
}
.gr-break {
  position: absolute;
  bottom: -9px;
  transform: translateX(-50%);
  padding: 0 6px;
  font-size: 15px;
  font-weight: 700;
  color: #fbbf24;
  background: var(--card);
}
.gr-group {
  height: 26px;
  padding-top: 9px;
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--subtle);
}
.gr-lane {
  position: relative;
  height: var(--row);
  transition: opacity 0.6s ease;
}
/* Spans that never ran stay dim, as slide 1's not-yet-revealed rows do. */
.gr-lane.never > * {
  opacity: 0.18;
}
.gr-grid-line {
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 1px dashed color-mix(in srgb, var(--border) 80%, transparent);
}
.gr-bar {
  position: absolute;
  top: calc(var(--row) / 2 - 13px);
  height: 26px;
  border-radius: 6px;
  background: var(--c);
  border: 1px dashed transparent;
  transition: background 0.6s ease, border-color 0.6s ease;
}
/* Still running: the bar has no end yet. */
.gr-bar.open {
  border-radius: 6px 0 0 6px;
  background: linear-gradient(90deg, var(--c) 75%, transparent);
}
.gr-bar.never {
  background: transparent;
  border-color: var(--border-strong);
}
.gr-label {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  white-space: nowrap;
  font-size: 14px;
  color: var(--fg-2);
  transition: color 0.6s ease;
}
.gr-label.right {
  margin-left: 10px;
}
.gr-label.left {
  margin-right: 10px;
}
.gr-label.inside {
  left: 10px;
  font-weight: 700;
  color: #0b0b0c;
}
.gr-label.worker {
  font-weight: 700;
  color: var(--fg);
}
.gr-label.worker span {
  font-weight: 400;
  color: var(--muted);
}

/* Lost: every Durable Object span turns into a ghost outline, activatePoll included. */
.gr.lost .gr-lane.gr-do:not(.never) {
  opacity: 0.4;
}
.gr.lost .gr-bar.ran,
.gr.lost .gr-bar.open {
  background: transparent;
  border-color: var(--subtle);
}
.gr.lost .gr-do .gr-label {
  color: var(--subtle);
}

.gr-sleep {
  position: absolute;
  top: calc(4px + 28px + 26px + var(--row) + 26px);
  bottom: 12px;
  border-left: 1px dashed #fbbf24;
  border-right: 1px dashed #fbbf24;
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, #fbbf24 10%, transparent) 0 10px,
    transparent 10px 20px
  );
  pointer-events: none;
  display: flex;
  justify-content: center;
  align-items: flex-end;
  padding-bottom: 8px;
  transition: opacity 0.6s ease;
}
.gr.lost .gr-sleep {
  opacity: 0.35;
}
.gr-sleep-label {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 4px 10px;
  white-space: nowrap;
  border: 1px solid color-mix(in srgb, #fbbf24 40%, transparent);
  border-radius: 10px;
  background: var(--bg);
}
.gr-sleep-label b {
  font-size: 13px;
  color: #fbbf24;
}
.gr-sleep-label span {
  font-size: 12px;
  color: var(--muted);
}

.gr-evict {
  position: absolute;
  top: calc(4px + 28px + 26px + var(--row) + 4px);
  bottom: 12px;
  width: 0;
  border-left: 2px solid #f87171;
  opacity: 0;
  transition: opacity 0.3s ease;
  pointer-events: none;
}
.gr.evicted .gr-evict {
  opacity: 1;
}
.gr.evicted:not(.lost) .gr-evict {
  animation: gr-flash 0.9s ease-out;
}
@keyframes gr-flash {
  0% {
    box-shadow: 0 0 0 0 #f87171;
  }
  30% {
    box-shadow: 0 0 60px 30px color-mix(in srgb, #f87171 50%, transparent);
  }
  100% {
    box-shadow: 0 0 0 0 transparent;
  }
}
/* Once the callout has gone, a small mark keeps the line named. */
.gr-evict-mark {
  position: absolute;
  left: 8px;
  bottom: 14px;
  font-size: 12px;
  font-weight: 700;
  color: #f87171;
  opacity: 0;
  transition: opacity 0.4s ease;
}
.gr.lost .gr-evict-mark {
  opacity: 1;
}

/* Tooltip-style boxes with a pointer towards what they describe. */
.gr-callout {
  --edge: var(--border-strong);
  --accent: var(--fg);
  position: absolute;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 7px 12px;
  white-space: nowrap;
  border: 1px solid var(--edge);
  border-radius: 8px;
  background: var(--muted-surface);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.45);
  font-family: "JetBrains Mono", monospace;
  opacity: 0;
  transform: translateY(4px);
  transition: opacity 0.35s ease, transform 0.35s ease;
  pointer-events: none;
}
.gr-callout.shown {
  opacity: 1;
  transform: none;
}
.gr-callout b {
  font-size: 14px;
  color: var(--accent);
}
.gr-callout span {
  font-size: 12px;
  color: var(--fg-2);
}
.gr-callout.danger {
  --edge: #dc2626;
  --accent: #fff;
  background: #dc2626;
}
.gr-callout.inline {
  flex-direction: row;
  align-items: baseline;
  gap: 10px;
}
.gr-callout.ok {
  --edge: color-mix(in srgb, #c4b5fd 55%, transparent);
  --accent: #c4b5fd;
}
.gr-callout::before {
  content: "";
  position: absolute;
  width: 10px;
  height: 10px;
  background: inherit;
  border: inherit;
  border-width: 0 0 1px 1px;
  border-style: solid;
}
.gr-callout.from-left::before {
  left: -6px;
  top: 12px;
  transform: rotate(45deg);
}
.gr-callout.from-top::before {
  left: 28px;
  top: -6px;
  transform: rotate(135deg);
}
</style>
