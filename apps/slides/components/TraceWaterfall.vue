<script setup lang="ts">
// One Timed Poll run as a trace viewer would draw it: a span tree on the left, bars on a
// shared time axis on the right, coloured by service as in TimedPollSequence. Each click
// reveals the next spans in time order. Effect.sleep makes no span, so the wait shows as
// a shaded gap, and Effect.retry re-runs ResultsSink.deliver, so each attempt is a span.
import { useSlideContext } from "@slidev/client"

defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

// Not to scale: at real scale the 60-second sleep would squeeze every other span into a
// sliver. Each bar has a hand-placed position (x) and width (w), as a percentage of the
// lane; the real durations are in the labels, and the axis breaks across the sleep.
const SLEEP = { x: 15, w: 22 }
const ticks = [
  { x: 0, label: "0 s" },
  { x: 40, label: "60.0 s" },
  { x: 100, label: "61.4 s" }
]

const colors = {
  PollTimer: "var(--brand)",
  WorkshopRoom: "#60a5fa",
  ResultsSink: "#f472b6",
  error: "#f87171"
} as const

const spans = [
  {
    at: 0,
    name: "PollTimer.run",
    service: "PollTimer",
    depth: 0,
    x: 0,
    w: 100,
    duration: "61.4 s"
  },
  {
    at: 1,
    name: "WorkshopRoom.activatePoll",
    service: "WorkshopRoom",
    depth: 1,
    x: 1,
    w: 12,
    duration: "16 ms"
  },
  {
    at: 3,
    name: "WorkshopRoom.closePoll",
    service: "WorkshopRoom",
    depth: 1,
    x: 40,
    w: 10,
    duration: "15 ms"
  },
  {
    at: 3,
    name: "WorkshopRoom.getResults",
    service: "WorkshopRoom",
    depth: 1,
    x: 51,
    w: 8,
    duration: "8 ms"
  },
  {
    at: 4,
    name: "ResultsSink.deliver",
    service: "ResultsSink",
    depth: 1,
    x: 72,
    w: 12,
    duration: "185 ms",
    error: "ResultsDeliveryFailed"
  },
  {
    at: 5,
    name: "ResultsSink.deliver",
    service: "ResultsSink",
    depth: 1,
    x: 89,
    w: 11,
    duration: "140 ms",
    note: "retry 1"
  }
] as const

const pct = (n: number) => `${n}%`
const color = (span: (typeof spans)[number]) =>
  "error" in span ? colors.error : colors[span.service]
// The error and retry tags sit to the left of their bars; durations sit inside.
const tag = (span: (typeof spans)[number]) =>
  "error" in span ? `✕ ${span.error}` : "note" in span ? span.note : undefined
</script>

<template>
  <div class="tw-wrap">
    <div class="tw" :class="{ still: !live }">
      <header class="tw-head">
        <div class="tw-title mono">
          <span class="tw-dot" :style="{ background: colors.PollTimer }"></span>
          PollTimer.run
        </div>
        <div class="tw-attrs mono">
          <span>service.name <b>workshop</b></span>
          <span>workshop.poll.id <b>7</b></span>
          <span><b>6</b> spans</span>
          <span class="tw-total"><b>61.4 s</b></span>
        </div>
      </header>

      <div class="tw-grid">
        <div class="tw-axis-spacer"></div>
        <div class="tw-axis mono">
          <span
            v-for="t in ticks"
            :key="t.x"
            class="tw-tick"
            :style="{ left: pct(t.x) }"
          >{{ t.label }}</span>
          <span
            class="tw-break"
            :style="{ left: pct(SLEEP.x + SLEEP.w / 2) }"
          >≈</span>
        </div>

        <template v-for="(span, i) in spans" :key="i">
          <div
            class="tw-name mono"
            :class="{ shown: step >= span.at, child: span.depth > 0 }"
          >
            <i class="tw-guide" v-if="span.depth > 0"></i>
            <span class="tw-dot" :style="{ background: color(span) }"></span>
            {{ span.name }}
          </div>
          <div class="tw-lane" :class="{ shown: step >= span.at }">
            <i
              v-for="t in ticks"
              :key="t.x"
              class="tw-grid-line"
              :style="{ left: pct(t.x) }"
            ></i>
            <div
              class="tw-bar"
              :class="{ error: 'error' in span }"
              :style="{ left: pct(span.x), width: pct(span.w), background: color(span) }"
            >
              <span class="tw-dur mono">{{ span.duration }}</span>
              <span
                v-if="tag(span)"
                class="tw-tag mono"
                :class="{ error: 'error' in span }"
              >{{ tag(span) }}</span>
            </div>
          </div>
        </template>

        <div
          class="tw-sleep"
          :class="{ shown: step >= 2 }"
          :style="{
            left: `calc(var(--pad) + var(--names) + var(--lane) * ${SLEEP.x / 100})`,
            width: `calc(var(--lane) * ${SLEEP.w / 100})`
          }"
        >
          <div class="tw-sleep-label mono">
            <b>Effect.sleep</b>
            <span>60 s · no span</span>
          </div>
        </div>
      </div>
    </div>
    <p class="tw-scale mono">Spans not to scale</p>
  </div>
</template>

<style scoped>
.tw {
  --names: 320px;
  --row: 56px;
  margin-top: 6px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  overflow: hidden;
}
.tw.still * {
  transition: none !important;
}
.tw-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 22px;
  border-bottom: 1px solid var(--border);
  background: color-mix(in srgb, var(--card) 100%, transparent);
}
.tw-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 17px;
  font-weight: 600;
  color: var(--fg);
}
.tw-attrs {
  display: flex;
  gap: 8px;
  font-size: 13px;
  color: var(--muted);
}
.tw-attrs span {
  padding: 3px 10px;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
}
.tw-attrs b {
  color: var(--fg);
  font-weight: 600;
}
.tw-attrs .tw-total {
  border-color: color-mix(in srgb, var(--brand) 40%, transparent);
}
.tw-attrs .tw-total b {
  color: var(--brand);
}
.tw-scale {
  margin: 10px 4px 0 !important;
  text-align: right;
  font-size: 14px !important;
  color: #fbbf24 !important;
}
.tw-grid {
  /* The lanes' width: the grid minus its side padding, the names column and the room
     kept on the right for labels. */
  --pad: 22px;
  --gutter: 70px;
  --lane: calc(100% - 2 * var(--pad) - var(--names) - var(--gutter));
  position: relative;
  display: grid;
  grid-template-columns: var(--names) 1fr;
  padding: 6px var(--pad) 16px;
}
.tw-axis {
  position: relative;
  height: 30px;
  margin-right: var(--gutter);
  border-bottom: 1px solid var(--border);
}
.tw-tick {
  position: absolute;
  bottom: 6px;
  white-space: nowrap;
  transform: translateX(-50%);
  font-size: 12px;
  color: var(--subtle);
}
.tw-tick:first-child {
  transform: none;
}
.tw-tick:nth-child(3) {
  transform: translateX(-100%);
}
.tw-break {
  position: absolute;
  bottom: -9px;
  transform: translateX(-50%);
  padding: 0 6px;
  font-size: 15px;
  font-weight: 700;
  color: #fbbf24;
  background: var(--card);
}
.tw-name {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  height: var(--row);
  font-size: 17px;
  color: var(--fg-2);
  opacity: 0.15;
  transition: opacity 0.4s ease;
}
.tw-name.child {
  padding-left: 26px;
}
.tw-name.shown,
.tw-lane.shown {
  opacity: 1;
}
.tw-guide {
  position: absolute;
  left: 4px;
  top: calc(var(--row) / -2);
  width: 16px;
  height: var(--row);
  border-left: 1px solid var(--border-strong);
  border-bottom: 1px solid var(--border-strong);
  border-bottom-left-radius: 6px;
}
.tw-dot {
  flex-shrink: 0;
  width: 9px;
  height: 9px;
  border-radius: 50%;
}
.tw-lane {
  position: relative;
  height: var(--row);
  margin-right: var(--gutter);
  opacity: 0.15;
  transition: opacity 0.4s ease;
}
.tw-grid-line {
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 1px dashed color-mix(in srgb, var(--border) 80%, transparent);
}
.tw-bar {
  position: absolute;
  top: calc(var(--row) / 2 - 14px);
  height: 28px;
  border-radius: 6px;
  transform-origin: left;
  transform: scaleX(0);
  transition: transform 0.6s cubic-bezier(0.65, 0, 0.35, 1);
}
.tw-lane.shown .tw-bar {
  transform: none;
}
.tw-bar.error {
  box-shadow: 0 0 0 3px color-mix(in srgb, #f87171 25%, transparent);
}
.tw-dur {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 700;
  color: #0b0b0c;
  white-space: nowrap;
}
.tw-tag {
  position: absolute;
  right: calc(100% + 10px);
  top: 50%;
  transform: translateY(-50%);
  white-space: nowrap;
  font-size: 14px;
  font-weight: 700;
  color: #f472b6;
}
.tw-tag.error {
  color: #f87171;
}
.tw-sleep {
  position: absolute;
  top: calc(6px + 30px + var(--row));
  bottom: 16px;
  border-left: 1px dashed #fbbf24;
  border-right: 1px dashed #fbbf24;
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, #fbbf24 10%, transparent) 0 10px,
    transparent 10px 20px
  );
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.5s ease;
  display: grid;
  place-items: center;
}
.tw-sleep.shown {
  opacity: 1;
}
.tw-sleep-label {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 12px;
  white-space: nowrap;
  border: 1px solid color-mix(in srgb, #fbbf24 40%, transparent);
  border-radius: 10px;
  background: var(--bg);
}
.tw-sleep-label b {
  font-size: 15px;
  color: #fbbf24;
}
.tw-sleep-label span {
  font-size: 13px;
  color: var(--muted);
}
</style>
