<script setup lang="ts">
// Lecture 5, slide 1, option 1: Lecture 4's slide 7 strips, honest version.
// One workflow lane on a time axis: a process strip (dashed rail, the process is a
// band that can be cut) and a storage shelf. Exercise 3 runs on layerMemory, so the
// journal and the TimeLimit clock sit in the process, not on the shelf.
// 0: activate writes the polls row; layerMemory holds the journal and TimeLimit in
// the isolate · 1: eviction cuts the strip and the layerMemory box goes with it; the
// next isolate has no record · 2: the shelf holds only the polls row, Poll 42 active.
// Slide 4 reuses this lane with the token moved down to the shelf.
// Not to scale. Every position is fixed, so nothing is measured.
import { useSlideContext } from "@slidev/client"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const W = 1136
const STRIP_X = 164
const TRACK_X = 276
const TRACK_W = W - TRACK_X - 34
const x = (p: number) => TRACK_X + (TRACK_W * p) / 100

// Percentages of the track.
const ACT = 12
const WRITE = 6
const MEM_FROM = 13
const MEM_TO = 41
const EVICT = 44
const DUE = 74

// Vertical layout, in px.
const AXIS = 28
const PAD = 20
const RAIL_H = 120
const GAP = 30
const SHELF_H = 84
const LANE_H = PAD + RAIL_H + GAP + SHELF_H + PAD
const LANE_TOP = 40
const RAIL_TOP = LANE_TOP + PAD
const RAIL_MID = RAIL_TOP + RAIL_H / 2
const SHELF_TOP = RAIL_TOP + RAIL_H + GAP
const SHELF_MID = SHELF_TOP + SHELF_H / 2
const CAP_TOP = LANE_TOP + LANE_H + 22
const CAP_H = 84
const H = CAP_TOP + CAP_H

const BAR_H = 34
const BAND_H = 100
const MEM_H = 84
const ROW_W = 216

const evicted = () => props.step >= 1
const shown = () => props.step >= 2

const captions = [
  {
    at: 0,
    html:
      "<code>layerMemory</code> keeps the journal and the <code>TimeLimit</code> clock in the isolate."
  },
  {
    at: 1,
    html:
      "<code>state.abort()</code> drops the isolate. The journal and the clock go with it."
  },
  {
    at: 2,
    html:
      "Storage still has Poll 42, <b>active</b>. Nothing in it records the run."
  }
]
</script>

<template>
  <div
    class="rt1"
    :class="{ still: !live, evicted: evicted(), shown: shown() }"
    :style="{ width: `${W}px`, height: `${H}px` }"
  >
    <!-- Time axis -->
    <div
      class="rt1-axis"
      :style="{ left: `${TRACK_X}px`, width: `${TRACK_W}px`, height: `${AXIS}px` }"
    >
    </div>
    <span class="rt1-tick mono" :style="{ left: `${x(0)}px` }">0 s</span>
    <span class="rt1-tick mono due" :style="{ left: `${x(DUE)}px` }">10 s</span>
    <span class="rt1-evict-tag mono" :style="{ left: `${x(EVICT)}px` }"
    >evicted</span>

    <!-- Lane card, name and outcome -->
    <section
      class="rt1-lane"
      :style="{ top: `${LANE_TOP}px`, height: `${LANE_H}px` }"
    >
    </section>
    <span class="rt1-name mono" :style="{ top: `${RAIL_MID}px` }"
    >workflow</span>
    <span class="rt1-end mono" :style="{ top: `${SHELF_MID}px` }">
      <svg viewBox="0 0 16 16" width="14" height="14">
        <path
          d="M4 4l8 8M12 4l-8 8"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
        />
      </svg>
      run lost
    </span>

    <!-- Process strip: a dashed rail; the process is a band on it -->
    <div
      class="rt1-rail"
      :style="{
        top: `${RAIL_TOP}px`,
        left: `${STRIP_X}px`,
        width: `${W - STRIP_X - 16}px`,
        height: `${RAIL_H}px`
      }"
    >
    </div>
    <span
      class="rt1-strip mono"
      :style="{ top: `${RAIL_MID}px`, left: `${STRIP_X + 14}px` }"
    >process</span>

    <div
      class="rt1-band gone"
      :style="{
        top: `${RAIL_MID - BAND_H / 2}px`,
        left: `${x(0) - 8}px`,
        width: `${(evicted() ? x(EVICT) : x(100)) - x(0) + 8}px`,
        height: `${BAND_H}px`
      }"
    >
    </div>
    <div
      class="rt1-bar gone"
      :style="{
        top: `${RAIL_MID - BAR_H / 2}px`,
        left: `${x(0)}px`,
        width: `${x(ACT) - x(0)}px`
      }"
    >
      activate
    </div>

    <!-- layerMemory: the journal and the TimeLimit clock, inside the process -->
    <div
      class="rt1-mem gone"
      :style="{
        top: `${RAIL_MID - MEM_H / 2}px`,
        left: `${x(MEM_FROM)}px`,
        width: `${x(MEM_TO) - x(MEM_FROM)}px`,
        height: `${MEM_H}px`
      }"
    >
      <span class="rt1-mem-tag mono">layerMemory</span>
      <div class="rt1-row journal mono">
        <svg viewBox="0 0 16 16" width="14" height="14">
          <path
            d="M3 2.5h10v11H3zM5.5 6h5M5.5 9h5"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linejoin="round"
          />
        </svg>
        journal: ActivatePoll
      </div>
      <div class="rt1-row token mono">
        <svg viewBox="0 0 16 16" width="14" height="14">
          <circle
            cx="8"
            cy="8"
            r="6.3"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
          />
          <path
            d="M8 4.5V8l2.4 1.6"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
          />
        </svg>
        TimeLimit
      </div>
    </div>

    <!-- The clock's fuse to 10 s, inside the process too -->
    <div
      class="rt1-fuse gone"
      :style="{
        top: `${RAIL_MID - 1}px`,
        left: `${x(MEM_TO) + 4}px`,
        width: `${(evicted() ? x(EVICT) : x(DUE)) - x(MEM_TO) - 4}px`
      }"
    >
    </div>

    <!-- After the cut: the next isolate starts with no record -->
    <span
      class="rt1-after mono"
      :style="{ left: `${x(EVICT) + 22}px`, top: `${RAIL_TOP + 26}px` }"
    >next isolate, no record of the run</span>
    <span
      class="rt1-after code mono"
      :style="{ left: `${x(EVICT) + 22}px`, top: `${RAIL_TOP + 64}px` }"
    >TimedPoll.poll(executionId) → None</span>

    <!-- The cut, through the process strip only -->
    <div
      class="rt1-cut"
      :style="{
        left: `${x(EVICT)}px`,
        top: `${AXIS}px`,
        height: `${RAIL_TOP + RAIL_H + 6 - AXIS}px`
      }"
    >
    </div>

    <!-- Storage strip: a solid shelf across the whole lane -->
    <div
      class="rt1-shelf"
      :style="{
        top: `${SHELF_TOP}px`,
        left: `${STRIP_X}px`,
        width: `${W - STRIP_X - 16}px`,
        height: `${SHELF_H}px`
      }"
    >
    </div>
    <span
      class="rt1-strip store mono"
      :style="{ top: `${SHELF_MID}px`, left: `${STRIP_X + 12}px` }"
    >
      <svg viewBox="0 0 16 18" width="14" height="16">
        <ellipse
          cx="8"
          cy="3.5"
          rx="6.5"
          ry="2.5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
        />
        <path
          d="M1.5 3.5v11c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5v-11M1.5 9c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
        />
      </svg>
      storage
    </span>

    <!-- Activate writes the polls row; that's all storage ever gets -->
    <div
      class="rt1-arrow"
      :style="{
        left: `${x(WRITE)}px`,
        top: `${RAIL_MID + BAR_H / 2 + 2}px`,
        height: `${SHELF_MID - 16 - (RAIL_MID + BAR_H / 2 + 2)}px`
      }"
    >
    </div>
    <div
      class="rt1-polls mono"
      :style="{
        top: `${SHELF_MID - 16}px`,
        left: `${x(WRITE) - 36}px`,
        width: `${ROW_W}px`
      }"
    >
      <span class="tbl">polls</span>
      <span>Poll 42</span>
      <span class="state">active</span>
    </div>
    <span
      class="rt1-empty mono"
      :style="{ left: `${x(WRITE) - 36 + ROW_W + 36}px`, top: `${SHELF_MID}px` }"
    >no journal rows · no TimeLimit clock</span>

    <!-- Captions, one per click -->
    <div
      class="rt1-caps"
      :style="{ top: `${CAP_TOP}px`, height: `${CAP_H}px` }"
    >
      <p
        v-for="c in captions"
        :key="c.at"
        :class="{ on: step >= c.at }"
      >
        <span class="n mono">{{ c.at + 1 }}</span>
        <span v-html="c.html"></span>
      </p>
    </div>
  </div>
</template>

<style scoped>
.rt1 {
  position: relative;
  --red: #f87171;
  --amber: #fbbf24;
  --blue: #60a5fa;
}
.rt1.still * {
  transition: none !important;
}
.rt1 > * {
  position: absolute;
}

/* Axis */
.rt1-axis {
  top: 0;
  border-bottom: 1px solid var(--border);
}
.rt1-tick {
  top: 4px;
  font-size: 13px;
  color: var(--subtle);
  white-space: nowrap;
}
.rt1-tick.due {
  transform: translateX(-50%);
}
.rt1-evict-tag {
  top: 3px;
  transform: translateX(-50%);
  padding: 0 6px;
  font-size: 12px;
  font-weight: 700;
  color: #fff;
  background: #dc2626;
  border-radius: 4px;
  opacity: 0;
  transition: opacity 0.3s ease;
}
.rt1.evicted .rt1-evict-tag {
  opacity: 1;
}

/* Lane */
.rt1-lane {
  left: 0;
  right: 0;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
}
.rt1-name {
  left: 22px;
  transform: translateY(-50%);
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--fg-2);
}
.rt1-end {
  left: 18px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 9px;
  transform: translateY(-50%);
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  color: var(--red);
  border: 1px solid color-mix(in srgb, var(--red) 50%, transparent);
  border-radius: 6px;
  opacity: 0;
  transition: opacity 0.4s ease;
}
.rt1.shown .rt1-end {
  opacity: 1;
}

/* Strip labels */
.rt1-strip {
  transform: translateY(-50%);
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  color: var(--subtle);
}
.rt1-strip.store {
  color: var(--muted);
}

/* Process strip */
.rt1-rail {
  border: 1px dashed var(--border-strong);
  border-radius: 10px;
}
.rt1-band {
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  background: color-mix(in srgb, var(--fg) 5%, transparent);
  mask-image: linear-gradient(to right, #000 88%, transparent);
  transition: width 0.5s ease, opacity 0.5s ease 0.3s;
}
.rt1.evicted .rt1-band {
  mask-image: none;
}

/* Everything in the process fades out together after the cut. */
.gone {
  transition: opacity 0.5s ease 0.3s, filter 0.5s ease 0.3s;
}
.rt1.evicted .gone {
  opacity: 0.2;
  filter: grayscale(1);
}

.rt1-bar {
  height: 34px;
  display: flex;
  align-items: center;
  padding: 0 10px;
  border-radius: 6px;
  white-space: nowrap;
  overflow: hidden;
  font-family: "JetBrains Mono", monospace;
  font-size: 14px;
  font-weight: 700;
  color: #0b0b0c;
  background: var(--blue);
}

/* layerMemory: an in-process box holding the journal and the clock */
.rt1-mem {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
  padding: 10px 10px 8px;
  border: 1px dashed color-mix(in srgb, var(--amber) 70%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, var(--amber) 7%, var(--card));
}
.rt1-mem-tag {
  position: absolute;
  top: -10px;
  left: 10px;
  padding: 0 6px;
  font-size: 13px;
  font-weight: 700;
  line-height: 18px;
  color: var(--amber);
  background: var(--card);
  border-radius: 4px;
}
.rt1-row {
  height: 26px;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 0 10px;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  border-radius: 999px;
}
.rt1-row.journal {
  color: var(--fg-2);
  border: 1px solid var(--border-strong);
  background: color-mix(in srgb, var(--fg) 6%, var(--card));
}
.rt1-row.token {
  align-self: flex-start;
  color: var(--brand);
  border: 1px solid color-mix(in srgb, var(--brand) 65%, transparent);
  background: color-mix(in srgb, var(--brand) 14%, var(--card));
}
.rt1-fuse {
  height: 0;
  border-top: 2px solid color-mix(in srgb, var(--brand) 55%, transparent);
  transition: width 0.5s ease, opacity 0.5s ease 0.3s;
}

/* After the cut */
.rt1-after {
  font-size: 14px;
  color: var(--muted);
  white-space: nowrap;
  opacity: 0;
  transition: opacity 0.4s ease 0.6s;
}
.rt1-after.code {
  font-size: 15px;
  color: var(--fg-2);
}
.rt1.evicted .rt1-after {
  opacity: 1;
}

.rt1-cut {
  width: 0;
  margin-left: -1px;
  border-left: 2px solid var(--red);
  opacity: 0;
  transition: opacity 0.3s ease;
}
.rt1.evicted .rt1-cut {
  opacity: 1;
}

/* Storage strip */
.rt1-shelf {
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  background: repeating-linear-gradient(
    90deg,
    color-mix(in srgb, var(--fg) 7%, var(--card)) 0 1px,
    color-mix(in srgb, var(--fg) 4%, var(--card)) 1px 28px
  );
  transition: border-color 0.4s ease;
}
.rt1.shown .rt1-shelf {
  border-color: color-mix(in srgb, var(--fg) 40%, transparent);
}
.rt1-arrow {
  width: 0;
  margin-left: -1px;
  border-left: 2px solid var(--blue);
}
.rt1-arrow::after {
  content: "";
  position: absolute;
  left: -6px;
  bottom: -2px;
  border-left: 5px solid transparent;
  border-right: 5px solid transparent;
  border-top: 7px solid var(--blue);
}
.rt1-polls {
  height: 32px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 12px;
  font-size: 13.5px;
  font-weight: 700;
  white-space: nowrap;
  color: var(--fg-2);
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  background: var(--card);
  transition: border-color 0.4s ease, box-shadow 0.4s ease;
}
.rt1-polls .tbl {
  color: var(--muted);
}
.rt1-polls .state {
  color: var(--amber);
}
.rt1.shown .rt1-polls {
  border-color: var(--amber);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--amber) 18%, transparent);
}
.rt1-empty {
  transform: translateY(-50%);
  font-size: 14px;
  font-style: italic;
  color: var(--muted);
  white-space: nowrap;
  opacity: 0;
  transition: opacity 0.4s ease 0.2s;
}
.rt1.shown .rt1-empty {
  opacity: 1;
}

/* Captions */
.rt1-caps {
  left: 0;
  right: 0;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 14px;
}
.rt1-caps p {
  margin: 0;
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 10px 14px;
  font-size: 15px;
  line-height: 1.35;
  color: var(--fg-2);
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card);
  opacity: 0;
  transition: opacity 0.4s ease 0.3s;
}
.rt1-caps p.on {
  opacity: 1;
}
.rt1-caps .n {
  flex: none;
  font-size: 13px;
  font-weight: 700;
  color: var(--subtle);
  padding-top: 1px;
}
.rt1-caps :deep(code) {
  font-family: "JetBrains Mono", monospace;
  font-size: 13.5px;
  color: var(--brand-soft);
}
.rt1-caps :deep(b) {
  color: var(--amber);
}
</style>
