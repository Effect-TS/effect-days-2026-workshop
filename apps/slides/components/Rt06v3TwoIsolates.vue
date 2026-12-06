<script setup lang="ts">
// Lecture 5, slide 6, option 3: the evicted run's waterfall, coloured by isolate.
// Real spans from the spike. The axis breaks across the 10-second gap between the
// eviction and the alarm (the hatched band), with its own scale on each side.
// Trimmed for space: WorkflowEngine.deferredResult (0 ms), DevWebhook.receive under the
// first POST, and the ResultsSink.deliver / DevWebhook.receive pair under the second
// DeliverResults.
// step 0: isolate 1's spans · 1: eviction and gap · 2: isolate 2's spans in the same
// trace · 3: the root that was never exported
import { useSlideContext } from "@slidev/client"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

// Lane layout, in percent of the bar area.
const A_END = 14 // 0 to 45 ms
const BREAK = { x: 14, w: 12 }
const EVICT = 20
const B_START = 26 // 10 550 ms to 12 750 ms
const xA = (t: number) => (t / 45) * A_END
const xB = (t: number) => B_START + ((t - 10550) / 2200) * (100 - B_START)

type Span = {
  name: string
  depth: number
  start: number
  dur: number
  isolate: 1 | 2
  note?: string
  orphan?: boolean
}

const spans: ReadonlyArray<Span> = [
  {
    name: "Workflow/TimedPoll.run",
    depth: 1,
    start: 0,
    dur: 40,
    isolate: 1,
    orphan: true
  },
  { name: "ActivatePoll", depth: 2, start: 0, dur: 25, isolate: 1 },
  {
    name: "WorkshopRoom.activatePoll",
    depth: 3,
    start: 13,
    dur: 7,
    isolate: 1
  },
  {
    name: "WorkflowEngine.scheduleClock",
    depth: 2,
    start: 25,
    dur: 5,
    isolate: 1
  },
  {
    name: "Workflow/-/DurableClock.run",
    depth: 1,
    start: 10556,
    dur: 10,
    isolate: 2
  },
  {
    name: "WorkflowEngine.deferredDone",
    depth: 2,
    start: 10556,
    dur: 5,
    isolate: 2
  },
  {
    name: "Workflow/TimedPoll.run",
    depth: 1,
    start: 10589,
    dur: 2149,
    isolate: 2,
    orphan: true
  },
  {
    name: "ActivatePoll",
    depth: 2,
    start: 10589,
    dur: 2,
    isolate: 2,
    note: "replayed, no SQL"
  },
  { name: "ClosePoll", depth: 2, start: 10593, dur: 19, isolate: 2 },
  {
    name: "WorkshopRoom.closePoll",
    depth: 3,
    start: 10603,
    dur: 5,
    isolate: 2
  },
  { name: "SnapshotResults", depth: 2, start: 10612, dur: 14, isolate: 2 },
  { name: "DeliverResults", depth: 2, start: 10626, dur: 1024, isolate: 2 },
  {
    name: "ResultsSink.deliver",
    depth: 3,
    start: 10636,
    dur: 1002,
    isolate: 2
  },
  {
    name: "POST /api/dev/webhook",
    depth: 4,
    start: 10643,
    dur: 1502,
    isolate: 2
  },
  {
    name: "Activity.retry/DeliverResults/1",
    depth: 2,
    start: 11650,
    dur: 19,
    isolate: 2
  },
  {
    name: "DurableClock/Activity.retry/DeliverResults/1",
    depth: 2,
    start: 11669,
    dur: 1023,
    isolate: 2
  },
  { name: "DeliverResults", depth: 2, start: 12692, dur: 37, isolate: 2 }
]

const ticks = [
  { x: 0, label: "0", align: "start" },
  { x: xB(10550), label: "10.55 s", align: "start" },
  { x: xB(11650), label: "11.65 s", align: "mid" },
  { x: 100, label: "12.75 s", align: "end" }
] as const

const left = (s: Span) => (s.isolate === 1 ? xA(s.start) : xB(s.start))
const width = (s: Span) => {
  const end = s.isolate === 1 ? xA(s.start + s.dur) : xB(s.start + s.dur)
  return Math.max(end - left(s), 0.5)
}
const ms = (n: number) => `${n} ms`
const pct = (n: number) => `${n}%`
// The two labels share one column just right of the gap band, each centred
// on its isolate's rows. Rows are 21px; the root row is row 0.
const ROW = 21
const LABEL_H = 32
const labelX = `calc(${B_START}% + 14px)`
const labelTop = (first: number, last: number) =>
  `${((first + last + 1) * ROW) / 2 - LABEL_H / 2}px`
const shown = (s: Span) => (s.isolate === 1 ? true : props.step >= 2)
</script>

<template>
  <div
    class="ti"
    :class="{ still: !live, gap: step >= 1, resumed: step >= 2, rooted: step >= 3 }"
  >
    <header class="ti-head mono">
      <div class="ti-title">
        Trace · Poll 42 <span>· executionId d91da054…</span>
      </div>
      <div class="ti-legend">
        <span class="ti-key"><i class="ti-sw one"></i>isolate 1</span>
        <span class="ti-key" :class="{ off: step < 2 }"><i
            class="ti-sw two"
          ></i>isolate 2</span>
        <span class="ti-key" :class="{ off: step < 3 }"><i
            class="ti-sw root"
          ></i>never exported</span>
      </div>
    </header>

    <div class="ti-body mono">
      <!-- Axis -->
      <div class="ti-row ti-axis">
        <div class="ti-name"></div>
        <div class="ti-dur"></div>
        <div class="ti-lane">
          <span
            v-for="t in ticks"
            :key="t.label"
            class="ti-tick"
            :class="t.align"
            :style="{ left: pct(t.x) }"
          >{{ t.label }}</span>
          <span class="ti-tick mid evict" :style="{ left: pct(EVICT) }"
          >5 s</span>
        </div>
      </div>

      <div class="ti-rows">
        <!-- The root: open when the isolate died, so never exported. -->
        <div class="ti-row ti-root">
          <div class="ti-name">PollTimer.run › TimedPoll.execute</div>
          <div class="ti-dur">?</div>
          <div class="ti-lane">
            <div class="ti-bar root" :style="{ left: '0%', width: '100%' }">
            </div>
          </div>
        </div>

        <div
          v-for="(s, i) in spans"
          :key="i"
          class="ti-row"
          :class="[`iso${s.isolate}`, { hidden: !shown(s) }]"
        >
          <div class="ti-name" :style="{ paddingLeft: `${s.depth * 14}px` }">
            {{ s.name }}<b v-if="s.orphan" class="ti-orphan">parent missing</b>
          </div>
          <div class="ti-dur">{{ ms(s.dur) }}</div>
          <div class="ti-lane">
            <div
              class="ti-bar"
              :style="{ left: pct(left(s)), width: pct(width(s)) }"
            >
            </div>
            <span
              v-if="s.note"
              class="ti-note"
              :style="{ left: pct(left(s) + width(s)) }"
            >{{ s.note }}</span>
          </div>
        </div>

        <!-- Overlays on the bar area: the gap, the eviction, and two callouts. -->
        <div class="ti-over">
          <div
            class="ti-gapband"
            :style="{ left: pct(BREAK.x), width: pct(BREAK.w) }"
          >
          </div>
          <div class="ti-evict" :style="{ left: pct(EVICT) }"></div>
          <div
            class="ti-callout bad"
            :style="{ left: labelX, top: labelTop(1, 4) }"
          >
            <b>Isolate 1 evicted</b>
          </div>
          <div
            class="ti-callout good"
            :style="{ left: labelX, top: labelTop(5, 6) }"
          >
            <b>Isolate 2</b>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ti {
  --one: #60a5fa;
  --two: var(--brand);
  --bad: #f87171;
  --gapc: #fbbf24;
  --row: 21px;
  --name: 396px;
  --durw: 72px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  overflow: hidden;
}
.ti.still * {
  transition: none !important;
}
.mono {
  font-family: "JetBrains Mono", monospace;
}
.ti-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 42px;
  padding: 0 18px;
  border-bottom: 1px solid var(--border);
  background: var(--card);
}
.ti-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--fg);
}
.ti-title span {
  font-weight: 400;
  color: var(--muted);
}
.ti-legend {
  display: flex;
  gap: 18px;
  font-size: 13px;
  color: var(--fg-2);
}
.ti-key {
  display: flex;
  align-items: center;
  gap: 7px;
  transition: opacity 0.4s ease;
}
.ti-key.off {
  opacity: 0.25;
}
.ti-sw {
  display: inline-block;
  width: 18px;
  height: 10px;
  border-radius: 3px;
}
.ti-sw.one {
  background: var(--one);
}
.ti-sw.two {
  background: var(--two);
}
.ti-sw.root {
  border: 1.5px dashed var(--muted);
}

.ti-body {
  padding: 2px 18px 10px;
}
.ti-rows {
  position: relative;
}
.ti-row {
  display: grid;
  grid-template-columns: var(--name) var(--durw) 1fr;
  align-items: center;
  height: var(--row);
  transition: opacity 0.5s ease;
}
.ti-row.hidden {
  opacity: 0;
}
.ti-name {
  display: flex;
  align-items: center;
  gap: 8px;
  overflow: hidden;
  white-space: nowrap;
  font-size: 13px;
  color: var(--fg-2);
}
.ti-dur {
  white-space: nowrap;
  padding-right: 10px;
  text-align: right;
  font-size: 13px;
  color: var(--subtle);
}
.ti-lane {
  position: relative;
  height: 100%;
}
.ti-bar {
  position: absolute;
  top: 4px;
  height: 13px;
  border-radius: 3px;
}
.iso1 .ti-bar {
  background: var(--one);
}
.iso2 .ti-bar {
  background: var(--two);
}
.ti-note {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  margin-left: 8px;
  white-space: nowrap;
  font-size: 13px;
  color: var(--muted);
}
.ti-orphan {
  padding: 0 6px;
  border: 1px solid color-mix(in srgb, var(--bad) 60%, transparent);
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
  line-height: 15px;
  color: var(--bad);
  opacity: 0;
  transition: opacity 0.4s ease;
}
.ti.rooted .ti-orphan {
  opacity: 1;
}

/* The root row: a dashed outline across the whole run, shown last. */
.ti-root {
  opacity: 0;
}
.ti.rooted .ti-root {
  opacity: 1;
}
.ti-root .ti-name {
  font-weight: 700;
  color: var(--muted);
}
.ti-bar.root {
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1.5px dashed var(--muted);
  background: transparent;
  font-size: 11px;
  color: var(--muted);
}

/* Axis */
.ti-axis {
  height: 26px;
  border-bottom: 1px solid var(--border);
}
.ti-tick {
  position: absolute;
  bottom: 4px;
  white-space: nowrap;
  font-size: 12px;
  color: var(--subtle);
}
.ti-tick.mid {
  transform: translateX(-50%);
}
.ti-tick.end {
  transform: translateX(-100%);
}
.ti-tick.evict {
  font-weight: 700;
  color: var(--bad);
  opacity: 0;
  transition: opacity 0.4s ease;
}
.ti.gap .ti-tick.evict {
  opacity: 1;
}

/* Overlays share the bar area's coordinates. */
.ti-over {
  position: absolute;
  top: 0;
  bottom: 0;
  left: calc(var(--name) + var(--durw));
  right: 0;
  pointer-events: none;
}
.ti-gapband {
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 1px dashed var(--gapc);
  border-right: 1px dashed var(--gapc);
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, var(--gapc) 12%, transparent) 0 8px,
    transparent 8px 16px
  );
  opacity: 0;
  transition: opacity 0.5s ease;
}
.ti-evict {
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 2px solid var(--bad);
  opacity: 0;
  transition: opacity 0.4s ease;
}
.ti.gap .ti-gapband,
.ti.gap .ti-evict {
  opacity: 1;
}

.ti-callout {
  --edge: var(--border-strong);
  --accent: var(--fg);
  position: absolute;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 2px;
  box-sizing: border-box;
  height: 32px;
  justify-content: center;
  padding: 0 12px;
  white-space: nowrap;
  border: 1px solid var(--edge);
  border-radius: 8px;
  background: var(--muted-surface);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.45);
  opacity: 0;
  transform: translateY(4px);
  transition: opacity 0.35s ease, transform 0.35s ease;
}
.ti-callout b {
  font-size: 14px;
  color: var(--accent);
}
.ti-callout span {
  font-size: 13px;
  color: var(--fg-2);
}
.ti-callout.bad {
  --edge: color-mix(in srgb, var(--bad) 60%, transparent);
  --accent: var(--bad);
}
.ti-callout.good {
  --edge: color-mix(in srgb, var(--two) 60%, transparent);
  --accent: var(--two);
}
.ti.gap .ti-callout.bad,
.ti.resumed .ti-callout.good {
  opacity: 1;
  transform: none;
}
</style>
