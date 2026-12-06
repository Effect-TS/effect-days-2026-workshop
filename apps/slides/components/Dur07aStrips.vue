<script setup lang="ts">
// Lecture 4, slide 7, alternative A: process and storage strips.
// Two lanes on one time axis, v1 on top, the workflow below. Each lane has a
// process strip (dashed rail, the process is a band that can be cut) and a
// storage strip (a solid shelf that spans the lane).
// v1's wait is an hourglass inside its process. The workflow's process only awaits;
// its wait is a TimeLimit token on the storage shelf.
// 0: both runs activate and wait · 1: eviction cuts both process strips; storage is
// untouched and v1's wait goes with its process · 2: the TimeLimit token fires at
// 10 s and the alarm starts a new process (close, snapshot, deliver); v1 stays empty
// · 3: the code, with inMemoryThreshold: 0 highlighted.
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
const EVICT = 36
const DUE = 62
const after = [
  { name: "close", from: 59, to: 70 },
  { name: "snapshot", from: 71, to: 85 },
  { name: "deliver", from: 86, to: 99 }
]

// Vertical layout, in px. Each lane: padding, process rail, gap, storage shelf, padding.
const AXIS = 28
const PAD = 14
const RAIL_H = 56
const GAP = 18
const SHELF_H = 48
const LANE_H = PAD + RAIL_H + GAP + SHELF_H + PAD
const V1_TOP = 40
const WF_TOP = V1_TOP + LANE_H + 16
const railTop = (lane: number) => lane + PAD
const railMid = (lane: number) => railTop(lane) + RAIL_H / 2
const shelfTop = (lane: number) => railTop(lane) + RAIL_H + GAP
const shelfMid = (lane: number) => shelfTop(lane) + SHELF_H / 2
// v1's cut reaches up to the evicted tag; the workflow's stays on its rail.
const cutTop = (lane: number) => lane === V1_TOP ? AXIS : railTop(lane) - 6
const CODE_TOP = WF_TOP + LANE_H + 20
const H = CODE_TOP + 58

const BAR_H = 32
const BAND_H = 44

const TOKEN_L = x(WRITE) - 18
const TOKEN_W = 132

const evicted = () => props.step >= 1
const woke = () => props.step >= 2

const lanes = [
  { key: "v1", top: V1_TOP, name: "v1", end: "run lost", ok: false },
  { key: "wf", top: WF_TOP, name: "workflow", end: "run finished", ok: true }
]
</script>

<template>
  <div
    class="d7a"
    :class="{ still: !live, evicted: evicted(), woke: woke() }"
    :style="{ width: `${W}px`, height: `${H}px` }"
  >
    <!-- Time axis -->
    <div
      class="d7a-axis"
      :style="{ left: `${TRACK_X}px`, width: `${TRACK_W}px`, height: `${AXIS}px` }"
    >
    </div>
    <span class="d7a-tick mono" :style="{ left: `${x(0)}px` }">0 s</span>
    <span class="d7a-tick mono due" :style="{ left: `${x(DUE)}px` }">10 s</span>
    <span class="d7a-evict-tag mono" :style="{ left: `${x(EVICT)}px` }"
    >evicted</span>

    <template v-for="lane in lanes" :key="lane.key">
      <!-- Lane card, name and outcome -->
      <section
        class="d7a-lane"
        :style="{ top: `${lane.top}px`, height: `${LANE_H}px` }"
      >
      </section>
      <span
        class="d7a-name mono"
        :style="{ top: `${railMid(lane.top)}px` }"
      >{{ lane.name }}</span>
      <span
        class="d7a-end mono"
        :class="lane.ok ? 'ok' : 'bad'"
        :style="{ top: `${shelfMid(lane.top)}px` }"
      >
        <svg v-if="lane.ok" viewBox="0 0 16 16" width="14" height="14">
          <path
            d="M3 8.5l3.2 3L13 4.5"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        <svg v-else viewBox="0 0 16 16" width="14" height="14">
          <path
            d="M4 4l8 8M12 4l-8 8"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
          />
        </svg>
        {{ lane.end }}
      </span>

      <!-- Process strip: a dashed rail; the process is a band on it -->
      <div
        class="d7a-rail"
        :style="{
          top: `${railTop(lane.top)}px`,
          left: `${STRIP_X}px`,
          width: `${W - STRIP_X - 16}px`,
          height: `${RAIL_H}px`
        }"
      >
      </div>
      <span
        class="d7a-strip mono"
        :style="{ top: `${railMid(lane.top)}px`, left: `${STRIP_X + 14}px` }"
      >process</span>
      <div
        class="d7a-band"
        :style="{
          top: `${railMid(lane.top) - BAND_H / 2}px`,
          left: `${x(0) - 8}px`,
          width: `${(evicted() ? x(EVICT) : x(100)) - x(0) + 8}px`,
          height: `${BAND_H}px`
        }"
      >
      </div>
      <div
        class="d7a-bar act"
        :style="{
          top: `${railMid(lane.top) - BAR_H / 2}px`,
          left: `${x(0)}px`,
          width: `${x(ACT) - x(0)}px`
        }"
      >
        activate
      </div>

      <!-- Storage strip: a solid shelf across the whole lane -->
      <div
        class="d7a-shelf"
        :style="{
          top: `${shelfTop(lane.top)}px`,
          left: `${STRIP_X}px`,
          width: `${W - STRIP_X - 16}px`,
          height: `${SHELF_H}px`
        }"
      >
      </div>
      <span
        class="d7a-strip store mono"
        :style="{ top: `${shelfMid(lane.top)}px`, left: `${STRIP_X + 12}px` }"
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

      <!-- The cut: through the process strip only (v1's also reaches up to its tag) -->
      <div
        class="d7a-cut"
        :style="{
          left: `${x(EVICT)}px`,
          top: `${cutTop(lane.top)}px`,
          height: `${railTop(lane.top) + RAIL_H + 6 - cutTop(lane.top)}px`
        }"
      >
      </div>
    </template>

    <!-- v1: the wait is a sleeping fiber inside the process -->
    <div
      class="d7a-sleep"
      :style="{
        top: `${railMid(V1_TOP) - BAR_H / 2}px`,
        left: `${x(ACT) + 6}px`,
        width: `${x(DUE) - x(ACT) - 6}px`
      }"
    >
      <svg viewBox="0 0 16 20" width="16" height="20">
        <path
          d="M3 1.5h10M3 18.5h10M4 1.5c0 4 4 5.5 4 8.5S4 14.5 4 18.5M12 1.5c0 4-4 5.5-4 8.5s4 4.5 4 8.5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
        />
        <path d="M6 17.5c.5-2 1.4-3 2-3s1.5 1 2 3z" fill="currentColor" />
      </svg>
    </div>

    <!-- Workflow: the process only awaits -->
    <div
      class="d7a-await"
      :style="{
        top: `${railMid(WF_TOP) - 1}px`,
        left: `${x(ACT) + 6}px`,
        width: `${(evicted() ? x(EVICT) : x(100)) - x(ACT) - 12}px`
      }"
    >
    </div>

    <!-- Workflow: activate writes the TimeLimit token to storage -->
    <div
      class="d7a-arrow down"
      :style="{
        left: `${x(WRITE)}px`,
        top: `${railMid(WF_TOP) + BAR_H / 2 + 2}px`,
        height: `${shelfMid(WF_TOP) - 14 - (railMid(WF_TOP) + BAR_H / 2 + 2)}px`
      }"
    >
    </div>
    <div
      class="d7a-token mono"
      :style="{
        top: `${shelfMid(WF_TOP) - 14}px`,
        left: `${TOKEN_L}px`,
        width: `${TOKEN_W}px`
      }"
    >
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
    <div
      class="d7a-fuse"
      :style="{
        top: `${shelfMid(WF_TOP) - 1}px`,
        left: `${TOKEN_L + TOKEN_W}px`,
        width: `${x(DUE) - TOKEN_L - TOKEN_W}px`
      }"
    >
    </div>

    <!-- Workflow: at 10 s the alarm starts a new process -->
    <div
      class="d7a-arrow up"
      :style="{
        left: `${x(DUE)}px`,
        top: `${railMid(WF_TOP) + BAR_H / 2 + 2}px`,
        height: `${shelfMid(WF_TOP) + 1 - (railMid(WF_TOP) + BAR_H / 2 + 2)}px`
      }"
    >
    </div>
    <span
      class="d7a-alarm mono"
      :style="{ left: `${x(DUE) + 12}px`, top: `${shelfMid(WF_TOP)}px` }"
    >alarm</span>
    <div
      class="d7a-band second"
      :style="{
        top: `${railMid(WF_TOP) - BAND_H / 2}px`,
        left: `${x(after[0].from) - 8}px`,
        width: `${x(100) - x(after[0].from) + 16}px`,
        height: `${BAND_H}px`
      }"
    >
    </div>
    <div
      v-for="s in after"
      :key="s.name"
      class="d7a-bar resumed"
      :class="s.name"
      :style="{
        top: `${railMid(WF_TOP) - BAR_H / 2}px`,
        left: `${x(s.from)}px`,
        width: `${x(s.to) - x(s.from)}px`
      }"
    >
      {{ s.name }}
    </div>

    <!-- Last click: the option that makes a 10-second sleep durable -->
    <section
      class="d7a-code"
      :class="{ shown: step >= 3 }"
      :style="{ top: `${CODE_TOP}px` }"
    >
      <pre class="mono"><span class="k">yield*</span> <span class="t">DurableClock</span>.<span class="f">sleep</span>({ <span class="p">name</span>: <span class="s">"TimeLimit"</span>, <span class="p">duration</span>, <mark><span class="p">inMemoryThreshold</span>: <span class="n">0</span></mark> })</pre>
    </section>
  </div>
</template>

<style scoped>
.d7a {
  position: relative;
  --red: #f87171;
  --amber: #fbbf24;
  --blue: #60a5fa;
  --pink: #f472b6;
}
.d7a.still * {
  transition: none !important;
}
.d7a > * {
  position: absolute;
}

/* Axis */
.d7a-axis {
  top: 0;
  border-bottom: 1px solid var(--border);
}
.d7a-tick {
  top: 4px;
  font-size: 13px;
  color: var(--subtle);
  white-space: nowrap;
}
.d7a-tick.due {
  transform: translateX(-50%);
}
.d7a-evict-tag {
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
.d7a.evicted .d7a-evict-tag {
  opacity: 1;
}

/* Lanes */
.d7a-lane {
  left: 0;
  right: 0;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
}
.d7a-name {
  left: 22px;
  transform: translateY(-50%);
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--fg-2);
}
.d7a-end {
  left: 18px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 9px;
  transform: translateY(-50%);
  font-size: 12.5px;
  font-weight: 700;
  white-space: nowrap;
  border: 1px solid;
  border-radius: 6px;
  opacity: 0;
  transition: opacity 0.4s ease;
}
.d7a.woke .d7a-end {
  opacity: 1;
}
.d7a-end.bad {
  color: var(--red);
  border-color: color-mix(in srgb, var(--red) 50%, transparent);
}
.d7a-end.ok {
  color: var(--brand);
  border-color: color-mix(in srgb, var(--brand) 45%, transparent);
}

/* Strip labels */
.d7a-strip {
  transform: translateY(-50%);
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  color: var(--subtle);
}
.d7a-strip.store {
  color: var(--muted);
}

/* Process strip: dashed and empty, so a process on it reads as temporary */
.d7a-rail {
  border: 1px dashed var(--border-strong);
  border-radius: 10px;
}
.d7a-band {
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  background: color-mix(in srgb, var(--fg) 5%, transparent);
  mask-image: linear-gradient(to right, #000 88%, transparent);
  transition: width 0.5s ease;
}
.d7a.evicted .d7a-band {
  mask-image: none;
}
.d7a-band.second {
  border-color: color-mix(in srgb, var(--brand) 45%, transparent);
  mask-image: none;
  opacity: 0;
  transition: opacity 0.5s ease 0.25s;
}
.d7a.woke .d7a-band.second {
  opacity: 1;
}

/* Storage strip: a solid shelf that spans the lane */
.d7a-shelf {
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  background: repeating-linear-gradient(
    90deg,
    color-mix(in srgb, var(--fg) 7%, var(--card)) 0 1px,
    color-mix(in srgb, var(--fg) 4%, var(--card)) 1px 28px
  );
}

/* Bars */
.d7a-bar,
.d7a-sleep {
  height: 32px;
  display: flex;
  align-items: center;
  padding: 0 10px;
  border-radius: 6px;
  white-space: nowrap;
  overflow: hidden;
  font-family: "JetBrains Mono", monospace;
  font-size: 14px;
  font-weight: 700;
  transition: opacity 0.5s ease;
}
.d7a-bar {
  color: #0b0b0c;
  background: var(--blue);
}
.d7a-bar.resumed {
  opacity: 0;
}
.d7a-bar.resumed.close {
  transition-delay: 0.35s;
}
.d7a-bar.resumed.snapshot {
  transition-delay: 0.5s;
}
.d7a-bar.resumed.deliver {
  background: var(--pink);
  transition-delay: 0.65s;
}
.d7a.woke .d7a-bar.resumed {
  opacity: 1;
}

/* v1's wait: a sleeping fiber in the process. The cut erases it. */
.d7a-sleep {
  justify-content: center;
  color: var(--amber);
  border: 1px dashed var(--amber);
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, var(--amber) 14%, transparent) 0 10px,
    transparent 10px 20px
  );
}
.d7a.evicted .d7a-sleep {
  opacity: 0;
}

/* The workflow's process only awaits. */
.d7a-await {
  height: 0;
  border-top: 2px dotted var(--subtle);
  transition: width 0.5s ease;
}

/* The TimeLimit token sits on the shelf, with its fuse to 10 s. */
.d7a-token {
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--brand);
  border: 1px solid color-mix(in srgb, var(--brand) 65%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--brand) 14%, var(--card));
}
.d7a-fuse {
  height: 0;
  border-top: 2px solid color-mix(in srgb, var(--brand) 55%, transparent);
  transition: border-color 0.4s ease;
}
.d7a.woke .d7a-fuse {
  border-color: var(--amber);
}

/* Arrows: the write down to storage, the alarm back up */
.d7a-arrow {
  width: 0;
  margin-left: -1px;
  border-left: 2px solid var(--brand);
}
.d7a-arrow::after {
  content: "";
  position: absolute;
  left: -6px;
  border-left: 5px solid transparent;
  border-right: 5px solid transparent;
}
.d7a-arrow.down::after {
  bottom: -2px;
  border-top: 7px solid var(--brand);
}
.d7a-arrow.up {
  border-color: var(--amber);
  opacity: 0;
  transition: opacity 0.4s ease 0.15s;
}
.d7a-arrow.up::after {
  top: -2px;
  border-bottom: 7px solid var(--amber);
}
.d7a.woke .d7a-arrow.up {
  opacity: 1;
}
.d7a-alarm {
  transform: translateY(-50%);
  font-size: 12.5px;
  font-weight: 700;
  color: var(--amber);
  opacity: 0;
  transition: opacity 0.4s ease 0.15s;
}
.d7a.woke .d7a-alarm {
  opacity: 1;
}

/* The cut: red, through the process strip only */
.d7a-cut {
  width: 0;
  margin-left: -1px;
  border-left: 2px solid var(--red);
  opacity: 0;
  transition: opacity 0.3s ease;
}
.d7a.evicted .d7a-cut {
  opacity: 1;
}

/* Last click: the code */
.d7a-code {
  left: 0;
  right: 0;
  height: 58px;
  display: flex;
  align-items: center;
  padding: 0 24px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--card);
  opacity: 0;
  transform: translateY(6px);
  transition: opacity 0.45s ease, transform 0.45s ease;
}
.d7a-code pre {
  margin: 0;
  font-size: 17px;
  line-height: 1.4;
  color: #dbd7caee;
  white-space: pre;
}
.d7a-code.shown {
  opacity: 1;
  transform: none;
}
/* Colours follow the deck's Shiki theme (vitesse-dark). */
.d7a-code .k {
  color: #4d9375;
}
.d7a-code .t {
  color: #5da994;
}
.d7a-code .f {
  color: #80a665;
}
.d7a-code .p {
  color: #b8a965;
}
.d7a-code .s {
  color: #c98a7d;
}
.d7a-code .n {
  color: #4c9a91;
}
.d7a-code mark {
  padding: 2px 6px;
  margin: 0 -1px;
  color: inherit;
  background: color-mix(in srgb, var(--amber) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--amber) 70%, transparent);
  border-radius: 5px;
}
</style>
