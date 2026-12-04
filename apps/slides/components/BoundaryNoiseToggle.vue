<script setup lang="ts">
// The Timed Poll run from "The trace writes itself", at three levels of detail. Click 0 is
// minimal: the 6-span trace from the slide before, where only the service methods are
// Effect.fn and every helper is Effect.fnUntraced. Click 1 is detailed: every helper is an
// Effect.fn too (33 spans), so each step and the repository calls under it can be read off
// the tree. Click 2 traces everything else that could be traced: the SQL client's own spans
// (sql.transaction and a `sqlite` span per statement, which it really does emit), every
// Telemetry.count, schema decoding of rows, and tiny pure helpers such as pollRef and
// toPoll. The rows shrink at each step and by the last the steps you'd name drown. Helper names are the real ones from
// WorkshopRoom.ts, RoomChanges.ts, LiveUpdates.ts, Telemetry.ts and repositories/, in the
// order activatePoll, closePoll and getResults call them.
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

// 0 minimal, 1 detailed, 2 everything.
const level = computed(() => Math.min(Math.max(props.step, 0), 2))
const levels = ["minimal", "detailed", "everything"] as const

// The same hand-placed, not-to-scale axis as TraceWaterfall.
const SLEEP = { x: 15, w: 22 }
const ticks = [0, 40, 100]

const colors = {
  PollTimer: "var(--brand)",
  WorkshopRoom: "#60a5fa",
  ResultsSink: "#f472b6",
  error: "#f87171",
  helper: "#71717a",
  noise: "#3f3f46"
} as const

type Row = {
  readonly name: string
  // Depth in the detailed trace, and in the everything trace when sql.transaction
  // pushes the rows inside a transaction down one level.
  readonly depth: number
  readonly deep?: number
  readonly x: number
  readonly w: number
  readonly kept?: "PollTimer" | "WorkshopRoom" | "ResultsSink"
  readonly noise?: boolean
  readonly error?: boolean
  readonly tag?: string
}

// A helper span: an Effect.fn in the detailed trace.
const h = (
  name: string,
  depth: number,
  x: number,
  w: number,
  deep = depth
): Row => ({
  name,
  depth,
  deep,
  x,
  w
})
// A span only the everything trace has.
const n = (name: string, deep: number, x: number, w: number): Row => ({
  name,
  depth: deep,
  deep,
  x,
  w,
  noise: true
})

// Polls.select runs two statements, decodes the rows and builds each Poll.
const select = (deep: number, x: number): ReadonlyArray<Row> => [
  n("sqlite", deep, x, 0.35),
  n("PollRow.decode", deep, x + 0.4, 0.2),
  n("sqlite", deep, x + 0.65, 0.3),
  n("Polls.toPoll", deep, x + 1, 0.2)
]

const rows: ReadonlyArray<Row> = [
  { name: "PollTimer.run", depth: 0, x: 0, w: 100, kept: "PollTimer" },
  {
    name: "WorkshopRoom.activatePoll",
    depth: 1,
    x: 1,
    w: 12,
    kept: "WorkshopRoom"
  },
  h("RoomChanges.transaction", 2, 1.4, 7.6),
  n("sql.transaction", 3, 1.5, 7.4),
  h("WorkshopRoom.loadPoll", 3, 1.8, 2.4, 4),
  h("Polls.find", 4, 2, 2, 5),
  h("Polls.selectOne", 5, 2.2, 1.7, 6),
  h("Polls.select", 6, 2.4, 1.4, 7),
  ...select(8, 2.45),
  h("Polls.findActive", 3, 4.4, 1.6, 4),
  h("Polls.selectOne", 4, 4.6, 1.3, 5),
  h("Polls.select", 5, 4.8, 1, 6),
  n("sqlite", 7, 4.85, 0.4),
  n("PollRow.decode", 7, 5.3, 0.2),
  h("Polls.setStatus", 3, 6.2, 1, 4),
  n("sqlite", 5, 6.3, 0.8),
  n("WorkshopRoom.pollRef", 4, 7.25, 0.15),
  h("RoomChanges.record", 3, 7.5, 1.4, 4),
  n("sqlite", 5, 7.55, 0.4),
  n("RoomChanges.stampedPolls", 5, 8, 0.2),
  n("sqlite", 5, 8.25, 0.5),
  h("LiveUpdates.record", 2, 9.3, 1.4),
  n("LiveUpdates.endStreams", 3, 9.4, 0.4),
  h("WorkshopRoom.recordTransition", 2, 11, 1.8),
  n("Telemetry.count", 3, 11.3, 1.2),
  {
    name: "WorkshopRoom.closePoll",
    depth: 1,
    x: 40,
    w: 10,
    kept: "WorkshopRoom"
  },
  h("RoomChanges.transaction", 2, 40.4, 5.6),
  n("sql.transaction", 3, 40.5, 5.4),
  h("WorkshopRoom.loadPoll", 3, 40.8, 2.4, 4),
  h("Polls.find", 4, 41, 2, 5),
  h("Polls.selectOne", 5, 41.2, 1.7, 6),
  h("Polls.select", 6, 41.4, 1.4, 7),
  ...select(8, 41.45),
  h("Polls.setStatus", 3, 43.4, 1, 4),
  n("sqlite", 5, 43.5, 0.8),
  n("WorkshopRoom.pollRef", 4, 44.55, 0.15),
  h("RoomChanges.record", 3, 44.8, 1.1, 4),
  n("sqlite", 5, 44.85, 0.35),
  n("RoomChanges.stampedPolls", 5, 45.25, 0.15),
  n("sqlite", 5, 45.45, 0.4),
  h("LiveUpdates.record", 2, 46.3, 1.4),
  n("LiveUpdates.endStreams", 3, 46.4, 0.4),
  h("WorkshopRoom.recordTransition", 2, 48, 1.7),
  n("Telemetry.count", 3, 48.3, 1.2),
  {
    name: "WorkshopRoom.getResults",
    depth: 1,
    x: 51,
    w: 8,
    kept: "WorkshopRoom"
  },
  h("WorkshopRoom.loadPoll", 2, 51.3, 2.6),
  h("Polls.find", 3, 51.5, 2.2),
  h("Polls.selectOne", 4, 51.7, 1.9),
  h("Polls.select", 5, 51.9, 1.6),
  ...select(6, 51.95),
  h("RoomChanges.pollRevision", 2, 54.3, 1.6),
  n("sqlite", 3, 54.4, 1.3),
  h("Responses.optionCounts", 2, 56.2, 2.4),
  n("sqlite", 3, 56.3, 1.4),
  n("Schema.decode", 3, 57.8, 0.3),
  n("ResultsSnapshot.make", 2, 58.7, 0.25),
  {
    name: "ResultsSink.deliver",
    depth: 1,
    x: 72,
    w: 12,
    kept: "ResultsSink",
    error: true,
    tag: "✕"
  },
  {
    name: "ResultsSink.deliver",
    depth: 1,
    x: 89,
    w: 11,
    kept: "ResultsSink",
    tag: "retry 1"
  }
]

const counts = [
  rows.filter((row) => row.kept).length,
  rows.filter((row) => !row.noise).length,
  rows.length
]
const pct = (n: number) => `${n}%`
const color = (row: Row) =>
  row.error
    ? colors.error
    : row.kept
    ? colors[row.kept]
    : row.noise
    ? colors.noise
    : colors.helper
</script>

<template>
  <div class="bn" :class="[`lvl-${level}`, { still: !live }]">
    <header class="bn-head">
      <div class="bn-title mono">
        <span class="bn-dot" :style="{ background: colors.PollTimer }"></span>
        PollTimer.run
      </div>
      <div class="bn-switch mono">
        <span
          v-for="(label, i) in levels"
          :key="label"
          class="bn-opt"
          :class="{ on: level === i }"
        >{{ label }}</span>
      </div>
      <div class="bn-count mono">
        <span class="bn-ns">
          <b
            v-for="(count, i) in counts"
            :key="i"
            class="bn-n"
            :class="{ on: level === i }"
          >{{ count }}</b>
        </span>
        <span>spans</span>
      </div>
    </header>

    <div class="bn-body">
      <div class="bn-axis">
        <div class="bn-axis-lane">
          <i
            class="bn-break"
            :style="{ left: pct(SLEEP.x + SLEEP.w / 2) }"
          >≈</i>
        </div>
      </div>

      <div class="bn-rows">
        <div
          class="bn-sleep"
          :style="{
            left: `calc(var(--names) + var(--lane) * ${SLEEP.x / 100})`,
            width: `calc(var(--lane) * ${SLEEP.w / 100})`
          }"
        >
          <div class="bn-sleep-label mono">
            <b>Effect.sleep</b>
            <span>no span</span>
          </div>
        </div>

        <div
          v-for="(row, i) in rows"
          :key="i"
          class="bn-row"
          :class="{ kept: row.kept, noise: row.noise, helper: !row.kept && !row.noise }"
        >
          <div
            class="bn-name mono"
            :style="{ '--depth': row.depth, '--deep': row.deep ?? row.depth }"
          >
            <span class="bn-dot" :style="{ background: color(row) }"></span>
            {{ row.name }}
            <span
              v-if="row.tag"
              class="bn-tag"
              :style="{ color: color(row) }"
            >{{ row.tag }}</span>
          </div>
          <div class="bn-lane">
            <i
              v-for="t in ticks"
              :key="t"
              class="bn-grid-line"
              :style="{ left: pct(t) }"
            ></i>
            <div
              class="bn-bar"
              :class="{ error: row.error }"
              :style="{ left: pct(row.x), width: pct(row.w), background: color(row) }"
            >
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bn {
  --names: 320px;
  --gutter: 64px;
  --lane: calc(100% - var(--names) - var(--gutter));
  --ease: cubic-bezier(0.65, 0, 0.35, 1);
  --t: 0.8s;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  overflow: hidden;
}
.bn.still * {
  transition: none !important;
}
.bn-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 10px 22px;
  border-bottom: 1px solid var(--border);
  background: var(--card);
}
.bn-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 17px;
  font-weight: 600;
  color: var(--fg);
}
.bn-switch {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  font-size: 13px;
}
.bn-opt {
  padding: 3px 10px;
  border-radius: 5px;
  color: var(--subtle);
  transition: background 0.4s ease, color 0.4s ease;
}
.bn-opt.on {
  color: #0b0b0c;
  font-weight: 700;
  background: var(--brand);
}
.lvl-2 .bn-opt.on {
  background: #a1a1aa;
}
.bn-count {
  position: relative;
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 3px 10px;
  font-size: 13px;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
}
.bn-ns {
  display: inline-grid;
  width: 2ch;
  justify-items: end;
}
.bn-n {
  grid-area: 1 / 1;
  font-size: 15px;
  color: var(--fg);
  opacity: 0;
  transition: opacity 0.4s ease;
}
.bn-n.on {
  opacity: 1;
}
.bn-body {
  padding: 0 22px 10px;
}
.bn-axis {
  display: grid;
  grid-template-columns: var(--names) 1fr;
  height: 16px;
  margin-right: var(--gutter);
  border-bottom: 1px solid var(--border);
}
.bn-axis-lane {
  position: relative;
  grid-column: 2;
}
.bn-break {
  position: absolute;
  bottom: -9px;
  transform: translateX(-50%);
  padding: 0 6px;
  font-size: 15px;
  font-weight: 700;
  font-style: normal;
  color: #fbbf24;
  background: var(--card);
}
.bn-rows {
  position: relative;
  height: 418px;
  padding-top: 4px;
}

/* A row's size is the whole effect. Minimal has six roomy rows; detailed brings in the
   helpers at 12.5 px, still readable; everything adds the rest and halves every row, so
   the same box holds twice as many and the names turn to texture. */
.bn-row {
  position: relative;
  display: grid;
  grid-template-columns: var(--names) 1fr;
  height: 12.5px;
  transition: height var(--t) var(--ease), opacity var(--t) ease;
}
.lvl-0 .bn-row.kept {
  height: 56px;
}
.lvl-0 .bn-row:not(.kept),
.lvl-1 .bn-row.noise {
  height: 0;
  opacity: 0;
}
.lvl-2 .bn-row {
  height: 6px;
}
.bn-name {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding-left: calc(var(--depth) * 12px);
  overflow: hidden;
  white-space: nowrap;
  font-size: 10px;
  line-height: 1;
  color: var(--muted);
  transition:
    font-size var(--t) var(--ease),
    padding-left var(--t) var(--ease),
    gap var(--t) var(--ease),
    color var(--t) ease;
}
.bn-row.kept .bn-name {
  color: var(--fg);
  font-weight: 600;
}
.bn-row.noise .bn-name {
  color: var(--subtle);
}
.lvl-0 .bn-name {
  gap: 10px;
  font-size: 16px;
}
.lvl-2 .bn-name {
  gap: 3px;
  padding-left: calc(var(--deep) * 12px);
  font-size: 5.5px;
  color: var(--subtle);
}
.bn-dot {
  flex-shrink: 0;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  transition: width var(--t) var(--ease), height var(--t) var(--ease);
}
.lvl-0 .bn-row .bn-dot {
  width: 9px;
  height: 9px;
}
.lvl-2 .bn-row .bn-dot {
  width: 4px;
  height: 4px;
}
.bn-title .bn-dot {
  width: 9px;
  height: 9px;
}
.bn-lane {
  position: relative;
  margin-right: var(--gutter);
}
.bn-grid-line {
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 1px dashed color-mix(in srgb, var(--border) 80%, transparent);
}
.bn-bar {
  position: absolute;
  top: 2px;
  bottom: 2px;
  min-width: 3px;
  border-radius: 2px;
  transition: top var(--t) var(--ease), bottom var(--t) var(--ease);
}
.lvl-0 .bn-bar {
  top: 16px;
  bottom: 16px;
}
.lvl-2 .bn-bar {
  top: 1px;
  bottom: 1px;
}
.bn-tag {
  font-size: 0.87em;
  font-weight: 700;
}
.bn-bar.error {
  box-shadow: 0 0 0 2px color-mix(in srgb, #f87171 25%, transparent);
}
.bn-sleep {
  position: absolute;
  top: 16px;
  bottom: 0;
  z-index: 0;
  display: grid;
  place-items: center;
  border-left: 1px dashed #fbbf24;
  border-right: 1px dashed #fbbf24;
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, #fbbf24 10%, transparent) 0 10px,
    transparent 10px 20px
  );
  pointer-events: none;
  transition: top var(--t) var(--ease);
}
.lvl-0 .bn-sleep {
  top: 60px;
}
.lvl-2 .bn-sleep {
  top: 10px;
}
.bn-sleep-label {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 6px 10px;
  white-space: nowrap;
  border: 1px solid color-mix(in srgb, #fbbf24 40%, transparent);
  border-radius: 10px;
  background: var(--bg);
}
.bn-sleep-label b {
  font-size: 14px;
  color: #fbbf24;
}
.bn-sleep-label span {
  font-size: 12px;
  color: var(--muted);
}
</style>
